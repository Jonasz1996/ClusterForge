package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"strings"
	"text/tabwriter"
	"time"

	"github.com/Jonasz1996/clusterforge/internal/auth"
	"github.com/Jonasz1996/clusterforge/internal/config"
	"github.com/Jonasz1996/clusterforge/internal/events"
	"github.com/Jonasz1996/clusterforge/internal/store"
)

// cliStore opent de database zoals de andere CLI-commando's.
func cliStore(ctx context.Context) (*store.Queries, *auth.Service, func(), error) {
	cfg, err := config.FromEnv()
	if err != nil {
		return nil, nil, nil, err
	}
	log := newLogger(cfg.LogLevel)
	pool, err := store.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return nil, nil, nil, err
	}
	if err := store.Migrate(ctx, pool); err != nil {
		pool.Close()
		return nil, nil, nil, err
	}
	q := store.New(pool)
	authSvc, err := auth.NewService(q, events.NewWriter(q, log), cfg.SessionTTL)
	if err != nil {
		pool.Close()
		return nil, nil, nil, err
	}
	return q, authSvc, pool.Close, nil
}

// userList (backlog 338) toont alle accounts: rol, 2FA, break-glass,
// Authentik, uitgeschakeld en de laatste login. Ook als de webinterface niet
// bereikbaar is.
func userList() error {
	ctx := context.Background()
	q, _, done, err := cliStore(ctx)
	if err != nil {
		return err
	}
	defer done()
	rows, err := q.ListUsersOverview(ctx)
	if err != nil {
		return err
	}
	w := tabwriter.NewWriter(os.Stdout, 0, 4, 2, ' ', 0)
	_, _ = fmt.Fprintln(w, "GEBRUIKER\tROL\t2FA\tSOORT\tAUTHENTIK\tSTAAT\tLAATSTE LOGIN\tNOTITIE")
	yes := func(b bool, y, n string) string {
		if b {
			return y
		}
		return n
	}
	for _, r := range rows {
		last := "nooit"
		if r.LastLogin.After(time.Unix(0, 0)) {
			last = r.LastLogin.Local().Format("2006-01-02 15:04")
		}
		note := strings.ReplaceAll(r.Note, "\n", " ")
		if r := []rune(note); len(r) > 40 {
			note = string(r[:39]) + "…"
		}
		_, _ = fmt.Fprintf(w, "%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n", r.Username, r.Role, yes(r.Totp, "ja", "nee"),
			yes(r.BreakGlass, "break-glass", "gewoon"), yes(r.Linked, "gekoppeld", "-"), yes(r.Disabled, "uitgeschakeld", "actief"), last, note)
	}
	return w.Flush()
}

// userBreakGlass (backlog 338): `user break-glass <naam> aan|uit`.
func userBreakGlass(args []string) error {
	if len(args) != 2 || (args[1] != "aan" && args[1] != "uit") {
		return errors.New("gebruik: clusterforge-server user break-glass <naam> aan|uit")
	}
	ctx := context.Background()
	_, authSvc, done, err := cliStore(ctx)
	if err != nil {
		return err
	}
	defer done()
	u, err := authSvc.SetBreakGlassByCLI(ctx, args[0], args[1] == "aan")
	if errors.Is(err, auth.ErrUnknownUser) {
		return fmt.Errorf("gebruiker %q bestaat niet (clusterforge-server user list)", args[0])
	}
	if err != nil {
		return err
	}
	if u.BreakGlass {
		fmt.Printf("%s is nu het break-glass-account: altijd beheerder, nooit aan Authentik gekoppeld; elke login geeft een kritieke melding.\n", u.Username)
	} else {
		fmt.Printf("%s is geen break-glass-account meer.\n", u.Username)
	}
	return nil
}

// userCreate (backlog 349) maakt een lokale gebruiker met een tijdelijk
// wachtwoord, zoals Accounts → Lokale gebruiker toevoegen: bij de eerste
// login stelt de gebruiker verplicht een eigen wachtwoord en 2FA in. Voor
// een tweede account (bv. break-glass) zonder webinterface.
func userCreate(args []string) error {
	fs := flag.NewFlagSet("user create", flag.ContinueOnError)
	role := fs.String("rol", "viewer", "rol: admin (beheerder) of viewer (alleen-lezen)")
	ttl := fs.Duration("geldig", 24*time.Hour, "hoe lang het tijdelijke wachtwoord werkt (hoogstens 24h)")
	fs.Usage = func() {
		fmt.Fprintln(os.Stderr, "gebruik: clusterforge-server user create <naam> [-rol admin|viewer] [-geldig 24h]")
		fs.PrintDefaults()
	}
	var name string
	if len(args) > 0 && !strings.HasPrefix(args[0], "-") {
		name, args = args[0], args[1:]
	}
	if err := fs.Parse(args); err != nil {
		return err
	}
	if name == "" && fs.NArg() > 0 {
		name = fs.Arg(0)
	}
	if name == "" {
		fs.Usage()
		return errors.New("geef een gebruikersnaam")
	}
	if *role != "admin" && *role != "viewer" {
		return errors.New("-rol is admin of viewer")
	}
	ctx := context.Background()
	_, authSvc, done, err := cliStore(ctx)
	if err != nil {
		return err
	}
	defer done()
	res, err := authSvc.CreateLocalUserByCLI(ctx, name, store.UserRole(*role), *ttl)
	if err != nil {
		return err
	}
	fmt.Printf("gebruiker %s aangemaakt met rol %s\n", res.User.Username, res.User.Role)
	fmt.Printf("tijdelijk wachtwoord (één keer, tot %s): %s\n", res.ExpiresAt.Local().Format("2006-01-02 15:04"), res.TempPassword)
	fmt.Println("Bij de eerste login stelt de gebruiker een eigen wachtwoord en 2FA in. Dit wachtwoord wordt nergens bewaard.")
	return nil
}
