import { createFileRoute, Outlet, useNavigate, Link, useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated")({ component: AuthGate });

function AuthGate() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth" });
  }, [user, loading, navigate]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        Carregando...
      </div>
    );
  }

  const isOnboarding = location.pathname.startsWith("/onboarding");

  return (
    <div className="min-h-screen bg-background">
      {!isOnboarding && (
        <header className="border-b border-border-subtle bg-surface">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
            <Link to="/dashboard" className="flex items-center gap-2">
              <div className="h-7 w-7 rounded-full bg-gradient-to-br from-deep-blue to-forest" />
              <span className="text-lg font-bold tracking-tight">Polaris Roadmap</span>
            </Link>
            <nav className="flex items-center gap-4">
              <Link to="/dashboard" className="text-sm font-medium text-muted-foreground hover:text-foreground" activeProps={{ className: "text-sm font-medium text-foreground" }}>
                Cronograma
              </Link>
              <Button
                variant="ghost" size="sm"
                onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/" }); }}
              >
                Sair
              </Button>
            </nav>
          </div>
        </header>
      )}
      <Outlet />
    </div>
  );
}
