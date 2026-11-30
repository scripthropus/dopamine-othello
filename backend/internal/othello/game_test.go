package othello

import (
	"errors"
	"testing"
)

func TestNewGame(t *testing.T) {
	g := NewGame()
	if g.Turn() != Black || g.IsOver() || g.Outcome() != InProgress {
		t.Fatalf("unexpected initial state: turn=%v over=%v", g.Turn(), g.IsOver())
	}
	if len(g.Moves()) != 0 {
		t.Error("history must start empty")
	}
}

func TestPlayTurnAlternation(t *testing.T) {
	g := NewGame()
	if _, err := g.Play(White, 2, 4); !errors.Is(err, ErrNotYourTurn) {
		t.Fatalf("white first: err = %v, want ErrNotYourTurn", err)
	}
	if _, err := g.Play(Black, 2, 3); err != nil {
		t.Fatal(err)
	}
	if g.Turn() != White {
		t.Fatalf("turn = %v, want white", g.Turn())
	}
	if _, err := g.Play(Black, 2, 4); !errors.Is(err, ErrNotYourTurn) {
		t.Fatalf("black twice: err = %v, want ErrNotYourTurn", err)
	}
	if _, err := g.Play(White, 2, 4); err != nil {
		t.Fatal(err)
	}
	if got := len(g.Moves()); got != 2 {
		t.Errorf("history length = %d, want 2", got)
	}
}

func TestPlayRejectsBadMovesWithoutStateChange(t *testing.T) {
	g := NewGame()
	before := g.Board()
	cases := []struct {
		name string
		r, c int
		want error
	}{
		{"illegal", 0, 0, ErrIllegalMove},
		{"occupied", 3, 3, ErrIllegalMove},
		{"out of bounds", 8, 8, ErrOutOfBounds},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := g.Play(Black, tc.r, tc.c); !errors.Is(err, tc.want) {
				t.Fatalf("err = %v, want %v", err, tc.want)
			}
			if g.Board() != before || g.Turn() != Black || len(g.Moves()) != 0 {
				t.Error("state changed after rejected move")
			}
		})
	}
}

func TestMovesReturnsCopy(t *testing.T) {
	g := NewGame()
	if _, err := g.Play(Black, 2, 3); err != nil {
		t.Fatal(err)
	}
	m := g.Moves()
	m[0].R = 7
	if g.Moves()[0].R != 2 {
		t.Error("Moves() must return a copy")
	}
}

// 黒の手番の後、白に合法手がないが黒はまだ打てるため、白がパスになるケース。
func TestPass(t *testing.T) {
	b := mustGrid(t, [Size]string{
		"XO......",
		"........",
		"........",
		"........",
		"........",
		"........",
		"........",
		".OXXXXXX",
	})
	g, err := NewGameFrom(b, Black)
	if err != nil {
		t.Fatal(err)
	}

	res, err := g.Play(Black, 0, 2)
	if err != nil {
		t.Fatal(err)
	}
	if !res.Passed || res.GameOver {
		t.Fatalf("res = %+v, want Passed", res)
	}
	if g.Turn() != Black || g.IsOver() {
		t.Fatalf("turn=%v over=%v, want black to move again", g.Turn(), g.IsOver())
	}
	if _, err := g.Play(White, 7, 0); !errors.Is(err, ErrNotYourTurn) {
		t.Fatalf("white during pass: err = %v, want ErrNotYourTurn", err)
	}

	res, err = g.Play(Black, 7, 0)
	if err != nil {
		t.Fatal(err)
	}
	if !res.GameOver || !g.IsOver() {
		t.Fatalf("res = %+v, want GameOver", res)
	}
	if g.Outcome() != BlackWins {
		t.Errorf("outcome = %v, want black_wins", g.Outcome())
	}
	if g.LegalMoves() != 0 {
		t.Error("no legal moves expected after game over")
	}
	if _, err := g.Play(Black, 0, 3); !errors.Is(err, ErrGameOver) {
		t.Fatalf("after game over: err = %v, want ErrGameOver", err)
	}
}

// 相手の石を全滅させて早期決着するケース（パスは発生せず、双方とも打てる場所がない）。
func TestWipeout(t *testing.T) {
	b := mustGrid(t, [Size]string{
		"XO......",
		"........",
		"........",
		"........",
		"........",
		"........",
		"........",
		"........",
	})
	g, err := NewGameFrom(b, Black)
	if err != nil {
		t.Fatal(err)
	}
	res, err := g.Play(Black, 0, 2)
	if err != nil {
		t.Fatal(err)
	}
	if !res.GameOver || res.Passed {
		t.Fatalf("res = %+v, want GameOver only", res)
	}
	if g.Outcome() != BlackWins {
		t.Errorf("outcome = %v, want black_wins", g.Outcome())
	}
}

func TestOutcomeDraw(t *testing.T) {
	// 石数が1対1で、双方とも打てる場所がない状態。
	dead := mustGrid(t, [Size]string{
		"X.......",
		"........",
		"........",
		"........",
		"........",
		"........",
		"........",
		".......O",
	})
	g, err := NewGameFrom(dead, Black)
	if err != nil {
		t.Fatal(err)
	}
	if !g.IsOver() || g.Outcome() != Draw {
		t.Fatalf("over=%v outcome=%v, want over draw", g.IsOver(), g.Outcome())
	}
}

func TestNewGameFromAutoPass(t *testing.T) {
	// 白番で開始するが黒しか打てない盤面のため、自動的に黒番へ切り替わるケース。
	b := mustGrid(t, [Size]string{
		"XO......",
		"........",
		"........",
		"........",
		"........",
		"........",
		"........",
		"........",
	})
	g, err := NewGameFrom(b, White)
	if err != nil {
		t.Fatal(err)
	}
	if g.Turn() != Black || g.IsOver() {
		t.Fatalf("turn=%v over=%v, want black, not over", g.Turn(), g.IsOver())
	}
	if _, err := NewGameFrom(b, Player(0)); !errors.Is(err, ErrInvalidPlayer) {
		t.Errorf("err = %v, want ErrInvalidPlayer", err)
	}
}

func TestReset(t *testing.T) {
	g := NewGame()
	if _, err := g.Play(Black, 2, 3); err != nil {
		t.Fatal(err)
	}
	g.Reset()
	if g.Board() != InitialBoard() || g.Turn() != Black || g.IsOver() || len(g.Moves()) != 0 {
		t.Error("Reset did not restore the initial state")
	}
}

func TestOutcomeString(t *testing.T) {
	want := map[Outcome]string{
		InProgress: "in_progress", BlackWins: "black_wins",
		WhiteWins: "white_wins", Draw: "draw",
	}
	for o, s := range want {
		if o.String() != s {
			t.Errorf("%d.String() = %q, want %q", o, o.String(), s)
		}
	}
}
