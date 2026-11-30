// othello パッケージはオセロ（リバーシ）のルールを実装する。
//
// 入出力を持たない純粋なロジックであり、単体テストを単独で実行できるほか、
// ルーム/WebSocket層やレーティングシステム、対局リプレイでも再利用できる。
//
// 盤面は64ビットのビットボードの組で表現する。
// マス (r, c) はビット r*8+c に対応し、行0・列0を最下位ビットとすることで、
// フロントエンドで使われる行優先の grid[r][c] レイアウトと一致させる。
package othello

import (
	"errors"
	"math/bits"
	"strings"
)

// Size は盤面の1辺の長さ。
const Size = 8

var (
	// ErrOutOfBounds は座標が盤面外にある場合に返される。
	ErrOutOfBounds = errors.New("othello: coordinate out of bounds")
	// ErrIllegalMove は着手で石を1枚も反転できない場合や、
	// すでに石が置かれたマスを指定した場合に返される。
	ErrIllegalMove = errors.New("othello: illegal move")
	// ErrInvalidPlayer は Black または White 以外のプレイヤーが指定された場合に返される。
	ErrInvalidPlayer = errors.New("othello: invalid player")
	// ErrInvalidBoard は盤面定義に不整合がある場合に返される。
	ErrInvalidBoard = errors.New("othello: invalid board")
)

// Player は2つの陣営のいずれかを表す。
// 値はフロントエンドの CellValue（1: BLACK、2: WHITE）と一致する。
type Player uint8

const (
	Black Player = 1
	White Player = 2
)

// Valid は p が Black または White かどうかを返す。
func (p Player) Valid() bool { return p == Black || p == White }

// Opponent はもう一方の陣営を返す。
func (p Player) Opponent() Player {
	if p == Black {
		return White
	}
	return Black
}

func (p Player) String() string {
	switch p {
	case Black:
		return "black"
	case White:
		return "white"
	default:
		return "invalid"
	}
}

// Cell はマスの内容を表す。値はフロントエンドの
// CellValue（0: EMPTY、1: BLACK、2: WHITE）と一致する。
type Cell uint8

const (
	Empty     Cell = 0
	BlackCell Cell = 1
	WhiteCell Cell = 2
)

// Coord は盤面座標（行・列）を表し、どちらも [0, Size) の範囲内。
type Coord struct {
	R, C int
}

func inBounds(r, c int) bool {
	return r >= 0 && r < Size && c >= 0 && c < Size
}

func bitAt(r, c int) uint64 { return 1 << uint(r*Size+c) }

// Coords はビットボードを行優先順の座標スライスに展開する。
func Coords(b uint64) []Coord {
	out := make([]Coord, 0, bits.OnesCount64(b))
	for b != 0 {
		i := bits.TrailingZeros64(b)
		out = append(out, Coord{R: i / Size, C: i % Size})
		b &= b - 1
	}
	return out
}

// 行をまたぐシフトを防ぐための列マスク。
const (
	notColA uint64 = 0xfefefefefefefefe // 列0以外すべて
	notColH uint64 = 0x7f7f7f7f7f7f7f7f // 列7以外すべて
)

type direction struct {
	shift uint
	left  bool
	mask  uint64
}

func (d direction) apply(x uint64) uint64 {
	if d.left {
		return (x << d.shift) & d.mask
	}
	return (x >> d.shift) & d.mask
}

// 8方位をビットシフトで表したもの。
var directions = [8]direction{
	{shift: 1, left: true, mask: notColA},     // 東  (r,   c+1)
	{shift: 1, left: false, mask: notColH},    // 西  (r,   c-1)
	{shift: 8, left: true, mask: ^uint64(0)},  // 南  (r+1, c)
	{shift: 8, left: false, mask: ^uint64(0)}, // 北  (r-1, c)
	{shift: 9, left: true, mask: notColA},     // 南東 (r+1, c+1)
	{shift: 7, left: true, mask: notColH},     // 南西 (r+1, c-1)
	{shift: 7, left: false, mask: notColA},    // 北東 (r-1, c+1)
	{shift: 9, left: false, mask: notColH},    // 北西 (r-1, c-1)
}

// Board はイミュータブルなオセロの局面を表す（手番情報を持たない）。
// ゼロ値は空の盤面。
type Board struct {
	black uint64
	white uint64
}

// InitialBoard は標準の初期配置を返す。
func InitialBoard() Board {
	return Board{
		black: bitAt(3, 4) | bitAt(4, 3),
		white: bitAt(3, 3) | bitAt(4, 4),
	}
}

// NewBoard はビットボードから盤面を構築する。2つの集合は重複してはならない。
func NewBoard(black, white uint64) (Board, error) {
	if black&white != 0 {
		return Board{}, ErrInvalidBoard
	}
	return Board{black: black, white: white}, nil
}

// BoardFromGrid は行優先のグリッドから盤面を構築する。
func BoardFromGrid(grid [Size][Size]Cell) (Board, error) {
	var b Board
	for r := 0; r < Size; r++ {
		for c := 0; c < Size; c++ {
			switch grid[r][c] {
			case Empty:
			case BlackCell:
				b.black |= bitAt(r, c)
			case WhiteCell:
				b.white |= bitAt(r, c)
			default:
				return Board{}, ErrInvalidBoard
			}
		}
	}
	return b, nil
}

// Black は黒石のビットボードを返す。
func (b Board) Black() uint64 { return b.black }

// White は白石のビットボードを返す。
func (b Board) White() uint64 { return b.white }

// At はマス (r, c) の内容を返す。範囲外のマスは Empty となる。
func (b Board) At(r, c int) Cell {
	if !inBounds(r, c) {
		return Empty
	}
	m := bitAt(r, c)
	switch {
	case b.black&m != 0:
		return BlackCell
	case b.white&m != 0:
		return WhiteCell
	default:
		return Empty
	}
}

// Count は黒石と白石の数を返す。
func (b Board) Count() (black, white int) {
	return bits.OnesCount64(b.black), bits.OnesCount64(b.white)
}

// ToGrid は盤面を行優先のグリッドとして返す。
func (b Board) ToGrid() [Size][Size]Cell {
	var g [Size][Size]Cell
	for r := 0; r < Size; r++ {
		for c := 0; c < Size; c++ {
			g[r][c] = b.At(r, c)
		}
	}
	return g
}

func (b Board) sides(p Player) (me, opp uint64) {
	if p == Black {
		return b.black, b.white
	}
	return b.white, b.black
}

// LegalMoves は p が着手できるマスのビットボードを返す。
// 着手ができないプレイヤーの場合は 0 を返す。
func (b Board) LegalMoves(p Player) uint64 {
	if !p.Valid() {
		return 0
	}
	me, opp := b.sides(p)
	empty := ^(me | opp)
	var moves uint64
	for _, d := range directions {
		// 自石に直接隣接する相手の石を線方向に伸ばす（挟める相手の石は最大6枚）。
		t := d.apply(me) & opp
		for i := 0; i < 5; i++ {
			t |= d.apply(t) & opp
		}
		moves |= d.apply(t) & empty
	}
	return moves
}

// HasLegalMove は p に合法手が1つ以上あるかを返す。
func (b Board) HasLegalMove(p Player) bool { return b.LegalMoves(p) != 0 }

// Flips は p が (r, c) に着手した際に反転する石のビットボードを返す。
// 範囲外・占有済み・反転なしの場合は 0 を返す。
func (b Board) Flips(p Player, r, c int) uint64 {
	if !p.Valid() || !inBounds(r, c) {
		return 0
	}
	m := bitAt(r, c)
	if (b.black|b.white)&m != 0 {
		return 0
	}
	me, opp := b.sides(p)
	var flips uint64
	for _, d := range directions {
		var line uint64
		x := d.apply(m)
		for x&opp != 0 {
			line |= x
			x = d.apply(x)
		}
		if x&me != 0 {
			flips |= line
		}
	}
	return flips
}

// Apply は p の (r, c) への着手を適用し、新しい盤面と反転した石のビットボードを返す。
// レシーバは変更されない。
func (b Board) Apply(p Player, r, c int) (Board, uint64, error) {
	if !p.Valid() {
		return b, 0, ErrInvalidPlayer
	}
	if !inBounds(r, c) {
		return b, 0, ErrOutOfBounds
	}
	flips := b.Flips(p, r, c)
	if flips == 0 {
		return b, 0, ErrIllegalMove
	}
	m := bitAt(r, c)
	next := b
	if p == Black {
		next.black |= m | flips
		next.white &^= flips
	} else {
		next.white |= m | flips
		next.black &^= flips
	}
	return next, flips, nil
}

// String はデバッグ用に盤面を描画する（X: 黒、O: 白、.: 空き）。
func (b Board) String() string {
	var sb strings.Builder
	for r := 0; r < Size; r++ {
		for c := 0; c < Size; c++ {
			switch b.At(r, c) {
			case BlackCell:
				sb.WriteByte('X')
			case WhiteCell:
				sb.WriteByte('O')
			default:
				sb.WriteByte('.')
			}
		}
		sb.WriteByte('\n')
	}
	return sb.String()
}
