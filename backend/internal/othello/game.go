package othello

import "errors"

var (
	//ゲーム終了後に着手が試みられた際に返されるエラー。
	ErrGameOver = errors.New("othello: game is over")
	//手番でない側が着手しようとした際に返されるエラー。
	ErrNotYourTurn = errors.New("othello: not your turn")
)

// 対局結果の状態を表す型。
type Outcome uint8

const (
	InProgress Outcome = iota
	BlackWins
	WhiteWins
	Draw
)

func (o Outcome) String() string {
	switch o {
	case InProgress:
		return "in_progress"
	case BlackWins:
		return "black_wins"
	case WhiteWins:
		return "white_wins"
	case Draw:
		return "draw"
	default:
		return "unknown"
	}
}

// 記録された1手分の着手情報。
type Move struct {
	Player Player
	R, C   int
}

// 着手が成功した際の影響を表す構造体。
type MoveResult struct {
	//着手によって反転した石のビットボード。
	Flipped uint64
	//相手に合法手がなくスキップされ、着手側が続けて打つ場合に true となる。
	Passed bool
	//この着手後に双方とも打てなくなった場合に true となる。
	GameOver bool
}

// 盤面、手番、パス、終局を含む対局全体を表す構造体。
// 並行利用には非対応であり、所有する Room 側でアクセスを直列化する。
type Game struct {
	board Board
	turn  Player
	over  bool
	moves []Move
}

// 初期配置・黒番から新しい対局を開始する。
func NewGame() *Game {
	return &Game{board: InitialBoard(), turn: Black}
}

// 任意の盤面から対局を開始する（テストや状態復元用）。
// turn に合法手がなければ自動的にパスされ、双方とも打てなければ終局となる。
func NewGameFrom(b Board, turn Player) (*Game, error) {
	if !turn.Valid() {
		return nil, ErrInvalidPlayer
	}
	g := &Game{board: b, turn: turn}
	switch {
	case b.HasLegalMove(turn):
	case b.HasLegalMove(turn.Opponent()):
		g.turn = turn.Opponent()
	default:
		g.over = true
	}
	return g, nil
}

// 標準の初期配置に戻す。
func (g *Game) Reset() {
	*g = Game{board: InitialBoard(), turn: Black}
}

// 現在の盤面を返す。
func (g *Game) Board() Board { return g.board }

// 手番を返す。終局後は最後に着手した側を返す。
func (g *Game) Turn() Player { return g.turn }

// 対局が終了したかどうかを返す。
func (g *Game) IsOver() bool { return g.over }

// 手番側の合法手を返す（終局後は 0）。
func (g *Game) LegalMoves() uint64 {
	if g.over {
		return 0
	}
	return g.board.LegalMoves(g.turn)
}

// 記録された着手履歴のコピーを返す。
func (g *Game) Moves() []Move {
	return append([]Move(nil), g.moves...)
}

// 対局結果を返す。進行中は InProgress を返す。
func (g *Game) Outcome() Outcome {
	if !g.over {
		return InProgress
	}
	b, w := g.board.Count()
	switch {
	case b > w:
		return BlackWins
	case w > b:
		return WhiteWins
	default:
		return Draw
	}
}

// プレイヤー p が (r, c) に着手する。
// p はクライアント入力ではなく接続のロールからサーバー側で決定する。
// パスや終局は自動的に解決される。
func (g *Game) Play(p Player, r, c int) (MoveResult, error) {
	if g.over {
		return MoveResult{}, ErrGameOver
	}
	if p != g.turn {
		return MoveResult{}, ErrNotYourTurn
	}
	next, flipped, err := g.board.Apply(p, r, c)
	if err != nil {
		return MoveResult{}, err
	}

	g.board = next
	g.moves = append(g.moves, Move{Player: p, R: r, C: c})

	res := MoveResult{Flipped: flipped}
	opp := p.Opponent()
	switch {
	case next.HasLegalMove(opp):
		g.turn = opp
	case next.HasLegalMove(p):
		g.turn = p
		res.Passed = true
	default:
		g.over = true
		res.GameOver = true
	}
	return res, nil
}
