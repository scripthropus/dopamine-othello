package othello

import (
	"errors"
	"math/rand"
	"sort"
	"testing"
)

// 参照実装（グリッドベース、ビット演算なし）

type naiveGrid [Size][Size]int

var naiveDirs = [8][2]int{
	{-1, -1}, {-1, 0}, {-1, 1},
	{0, -1}, {0, 1},
	{1, -1}, {1, 0}, {1, 1},
}

func naiveFrom(b Board) naiveGrid {
	var g naiveGrid
	for r := 0; r < Size; r++ {
		for c := 0; c < Size; c++ {
			g[r][c] = int(b.At(r, c))
		}
	}
	return g
}

func (g *naiveGrid) flips(p, r, c int) []Coord {
	if g[r][c] != 0 {
		return nil
	}
	var all []Coord
	for _, d := range naiveDirs {
		var line []Coord
		rr, cc := r+d[0], c+d[1]
		for inBounds(rr, cc) && g[rr][cc] == 3-p {
			line = append(line, Coord{rr, cc})
			rr += d[0]
			cc += d[1]
		}
		if inBounds(rr, cc) && g[rr][cc] == p {
			all = append(all, line...)
		}
	}
	return all
}

func (g *naiveGrid) moves(p int) []Coord {
	var out []Coord
	for r := 0; r < Size; r++ {
		for c := 0; c < Size; c++ {
			if len(g.flips(p, r, c)) > 0 {
				out = append(out, Coord{r, c})
			}
		}
	}
	return out
}

func (g *naiveGrid) play(p, r, c int) {
	for _, f := range g.flips(p, r, c) {
		g[f.R][f.C] = p
	}
	g[r][c] = p
}

func sortCoords(cs []Coord) []Coord {
	out := append([]Coord(nil), cs...)
	sort.Slice(out, func(i, j int) bool {
		if out[i].R != out[j].R {
			return out[i].R < out[j].R
		}
		return out[i].C < out[j].C
	})
	return out
}

func equalCoords(a, b []Coord) bool {
	a, b = sortCoords(a), sortCoords(b)
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func mustGrid(t *testing.T, rows [Size]string) Board {
	t.Helper()
	var g [Size][Size]Cell
	for r, row := range rows {
		if len(row) != Size {
			t.Fatalf("row %d: want %d chars, got %q", r, Size, row)
		}
		for c, ch := range row {
			switch ch {
			case 'X':
				g[r][c] = BlackCell
			case 'O':
				g[r][c] = WhiteCell
			case '.':
			default:
				t.Fatalf("bad char %q", ch)
			}
		}
	}
	b, err := BoardFromGrid(g)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

// ---- テスト ----

func TestBitLayout(t *testing.T) {
	cases := []struct {
		r, c int
		want uint64
	}{
		{0, 0, 1},
		{0, 7, 1 << 7},
		{1, 0, 1 << 8},
		{7, 7, 1 << 63},
	}
	for _, tc := range cases {
		if got := bitAt(tc.r, tc.c); got != tc.want {
			t.Errorf("bitAt(%d,%d) = %#x, want %#x", tc.r, tc.c, got, tc.want)
		}
	}
}

func TestInitialBoard(t *testing.T) {
	b := InitialBoard()
	if bl, wh := b.Count(); bl != 2 || wh != 2 {
		t.Fatalf("count = %d/%d, want 2/2", bl, wh)
	}
	if b.At(3, 3) != WhiteCell || b.At(4, 4) != WhiteCell ||
		b.At(3, 4) != BlackCell || b.At(4, 3) != BlackCell {
		t.Fatalf("unexpected initial layout:\n%s", b)
	}

	black := Coords(b.LegalMoves(Black))
	wantBlack := []Coord{{2, 3}, {3, 2}, {4, 5}, {5, 4}}
	if !equalCoords(black, wantBlack) {
		t.Errorf("black moves = %v, want %v", black, wantBlack)
	}
	white := Coords(b.LegalMoves(White))
	wantWhite := []Coord{{2, 4}, {3, 5}, {4, 2}, {5, 3}}
	if !equalCoords(white, wantWhite) {
		t.Errorf("white moves = %v, want %v", white, wantWhite)
	}
}

func TestApplyFlipsAndImmutability(t *testing.T) {
	b := InitialBoard()
	next, flipped, err := b.Apply(Black, 2, 3)
	if err != nil {
		t.Fatal(err)
	}
	if got := Coords(flipped); !equalCoords(got, []Coord{{3, 3}}) {
		t.Errorf("flipped = %v, want [{3 3}]", got)
	}
	if bl, wh := next.Count(); bl != 4 || wh != 1 {
		t.Errorf("after move count = %d/%d, want 4/1", bl, wh)
	}
	if next.At(2, 3) != BlackCell || next.At(3, 3) != BlackCell {
		t.Errorf("unexpected board:\n%s", next)
	}
	if b != InitialBoard() {
		t.Error("Apply mutated the receiver")
	}
}

func TestApplyErrors(t *testing.T) {
	b := InitialBoard()
	cases := []struct {
		name string
		p    Player
		r, c int
		want error
	}{
		{"occupied", Black, 3, 3, ErrIllegalMove},
		{"no flip", Black, 0, 0, ErrIllegalMove},
		{"white's move for black", Black, 2, 4, ErrIllegalMove},
		{"negative row", Black, -1, 0, ErrOutOfBounds},
		{"column too large", Black, 0, 8, ErrOutOfBounds},
		{"invalid player", Player(0), 2, 3, ErrInvalidPlayer},
		{"invalid player 3", Player(3), 2, 3, ErrInvalidPlayer},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, flipped, err := b.Apply(tc.p, tc.r, tc.c)
			if !errors.Is(err, tc.want) {
				t.Fatalf("err = %v, want %v", err, tc.want)
			}
			if got != b || flipped != 0 {
				t.Error("board/flips must be unchanged on error")
			}
		})
	}
}

// シフトが行の境界をまたいで回り込まないこと。
func TestNoRowWrapAround(t *testing.T) {
	// 黒が (0,6)、白が (0,7) の場合：素朴な1ビットシフトでは (0,7) と (1,0) がつながってしまう。
	b := mustGrid(t, [Size]string{
		"......XO",
		"........",
		"........",
		"........",
		"........",
		"........",
		"........",
		"........",
	})
	if got := b.LegalMoves(Black); got != 0 {
		t.Errorf("black must have no move, got %v", Coords(got))
	}
	if b.Flips(Black, 1, 0) != 0 {
		t.Error("(1,0) must not flip via row wrap-around")
	}

	// 逆方向の回り込み：白が (1,0)、黒が (0,7) 付近にある場合。
	b = mustGrid(t, [Size]string{
		".......X",
		"O.......",
		"........",
		"........",
		"........",
		"........",
		"........",
		"........",
	})
	if got := b.LegalMoves(Black); got != 0 {
		t.Errorf("black must have no move, got %v", Coords(got))
	}
	if got := b.LegalMoves(White); got != 0 {
		t.Errorf("white must have no move, got %v", Coords(got))
	}
}

func TestLongestLine(t *testing.T) {
	// 1行に6枚の相手石を挟む：取り得る最長のライン。
	b := mustGrid(t, [Size]string{
		".OOOOOOX",
		"........",
		"........",
		"........",
		"........",
		"........",
		"........",
		"........",
	})
	moves := Coords(b.LegalMoves(Black))
	if !equalCoords(moves, []Coord{{0, 0}}) {
		t.Fatalf("moves = %v, want [{0 0}]", moves)
	}
	next, flipped, err := b.Apply(Black, 0, 0)
	if err != nil {
		t.Fatal(err)
	}
	if n := len(Coords(flipped)); n != 6 {
		t.Errorf("flipped %d discs, want 6", n)
	}
	if bl, wh := next.Count(); bl != 8 || wh != 0 {
		t.Errorf("count = %d/%d, want 8/0", bl, wh)
	}
}

func TestMultiDirectionFlip(t *testing.T) {
	b := mustGrid(t, [Size]string{
		"X.X.....",
		".O.O....",
		"........",
		"X.O.X...",
		"........",
		"........",
		"........",
		"........",
	})
	// すべての合法手について反転する石が素朴な実装と一致すること。
	n := naiveFrom(b)
	for _, m := range Coords(b.LegalMoves(Black)) {
		_, flipped, err := b.Apply(Black, m.R, m.C)
		if err != nil {
			t.Fatal(err)
		}
		if !equalCoords(Coords(flipped), n.flips(1, m.R, m.C)) {
			t.Errorf("move %v: flips %v, naive %v", m, Coords(flipped), n.flips(1, m.R, m.C))
		}
	}
}

func TestGridRoundTrip(t *testing.T) {
	rng := rand.New(rand.NewSource(1))
	for i := 0; i < 100; i++ {
		var g [Size][Size]Cell
		for r := range g {
			for c := range g[r] {
				g[r][c] = Cell(rng.Intn(3))
			}
		}
		b, err := BoardFromGrid(g)
		if err != nil {
			t.Fatal(err)
		}
		if b.ToGrid() != g {
			t.Fatal("round trip mismatch")
		}
	}
}

func TestBoardValidation(t *testing.T) {
	if _, err := NewBoard(1, 1); !errors.Is(err, ErrInvalidBoard) {
		t.Errorf("overlap: err = %v, want ErrInvalidBoard", err)
	}
	var g [Size][Size]Cell
	g[0][0] = Cell(3)
	if _, err := BoardFromGrid(g); !errors.Is(err, ErrInvalidBoard) {
		t.Errorf("bad cell: err = %v, want ErrInvalidBoard", err)
	}
	if got := InitialBoard().At(-1, 0); got != Empty {
		t.Errorf("At out of range = %v, want Empty", got)
	}
}

func TestPlayerHelpers(t *testing.T) {
	if Black.Opponent() != White || White.Opponent() != Black {
		t.Error("Opponent broken")
	}
	if Player(0).Valid() || Player(3).Valid() || !Black.Valid() || !White.Valid() {
		t.Error("Valid broken")
	}
}

// パスや終局を含む多数のランダムな対局を通して、ビットボードエンジンと素朴な実装を比較する。
func TestRandomPlayoutsMatchNaive(t *testing.T) {
	const games = 500
	for seed := 0; seed < games; seed++ {
		rng := rand.New(rand.NewSource(int64(seed)))
		g := NewGame()
		n := naiveFrom(g.Board())
		turn := 1 // 黒番

		for step := 0; ; step++ {
			if step > 200 {
				t.Fatalf("seed %d: game did not terminate", seed)
			}
			nm := n.moves(turn)
			if g.IsOver() {
				if len(nm) != 0 || len(n.moves(3-turn)) != 0 {
					t.Fatalf("seed %d: engine over but naive still has moves", seed)
				}
				break
			}
			if int(g.Turn()) != turn {
				t.Fatalf("seed %d step %d: turn = %v, naive %d", seed, step, g.Turn(), turn)
			}
			if got := Coords(g.LegalMoves()); !equalCoords(got, nm) {
				t.Fatalf("seed %d step %d: moves %v, naive %v\n%s", seed, step, got, nm, g.Board())
			}
			if len(nm) == 0 {
				t.Fatalf("seed %d step %d: engine not over with no moves", seed, step)
			}

			m := nm[rng.Intn(len(nm))]
			wantFlips := n.flips(turn, m.R, m.C)
			prevDiscs := discs(g.Board())

			res, err := g.Play(Player(turn), m.R, m.C)
			if err != nil {
				t.Fatalf("seed %d step %d: Play(%v): %v", seed, step, m, err)
			}
			n.play(turn, m.R, m.C)

			if !equalCoords(Coords(res.Flipped), wantFlips) {
				t.Fatalf("seed %d step %d: flips %v, naive %v", seed, step, Coords(res.Flipped), wantFlips)
			}
			if got := naiveFrom(g.Board()); got != n {
				t.Fatalf("seed %d step %d: boards diverged\n%s", seed, step, g.Board())
			}
			if discs(g.Board()) != prevDiscs+1 {
				t.Fatalf("seed %d step %d: disc count must grow by exactly 1", seed, step)
			}

			// 素朴な実装の手番遷移ルール。
			switch {
			case len(n.moves(3-turn)) > 0:
				turn = 3 - turn
				if res.Passed || res.GameOver {
					t.Fatalf("seed %d step %d: unexpected pass/over flags", seed, step)
				}
			case len(n.moves(turn)) > 0:
				if !res.Passed || res.GameOver {
					t.Fatalf("seed %d step %d: expected Passed", seed, step)
				}
			default:
				if !res.GameOver || !g.IsOver() {
					t.Fatalf("seed %d step %d: expected GameOver", seed, step)
				}
			}
		}

		// 勝敗結果は最終的な石数と一致しなければならない。
		b, w := g.Board().Count()
		want := Draw
		if b > w {
			want = BlackWins
		} else if w > b {
			want = WhiteWins
		}
		if g.Outcome() != want {
			t.Fatalf("seed %d: outcome %v, want %v (%d-%d)", seed, g.Outcome(), want, b, w)
		}
		if len(g.Moves()) != discs(g.Board())-4 {
			t.Fatalf("seed %d: history length %d, discs %d", seed, len(g.Moves()), discs(g.Board()))
		}
	}
}

func discs(b Board) int {
	bl, wh := b.Count()
	return bl + wh
}

func perft(b Board, p Player, depth int) int {
	if depth == 0 {
		return 1
	}
	moves := b.LegalMoves(p)
	if moves == 0 {
		if !b.HasLegalMove(p.Opponent()) {
			return 1 // 終局
		}
		return perft(b, p.Opponent(), depth-1) // パス
	}
	total := 0
	for _, m := range Coords(moves) {
		next, _, err := b.Apply(p, m.R, m.C)
		if err != nil {
			panic(err)
		}
		total += perft(next, p.Opponent(), depth-1)
	}
	return total
}

// 有名な初期配置からの perft 値。
func TestPerft(t *testing.T) {
	want := []int{1, 4, 12, 56, 244, 1396, 8200, 55092, 390216}
	for depth, n := range want {
		if got := perft(InitialBoard(), Black, depth); got != n {
			t.Errorf("perft(%d) = %d, want %d", depth, got, n)
		}
	}
}

func BenchmarkLegalMoves(b *testing.B) {
	bd := InitialBoard()
	for i := 0; i < b.N; i++ {
		_ = bd.LegalMoves(Black)
	}
}

func BenchmarkPerft7(b *testing.B) {
	for i := 0; i < b.N; i++ {
		perft(InitialBoard(), Black, 7)
	}
}
