import { redirect } from "next/navigation";
import { isOpsAuthenticated } from "@/lib/ops-auth";
import { LoginSubmit } from "@/app/ops/login/login-submit";
import Brand from "@/app/ops/components/Brand";
import ThemeToggle from "@/app/ops/components/ThemeToggle";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await isOpsAuthenticated()) redirect("/ops");
  const { error } = await searchParams;
  const configured = Boolean(process.env.OPS_PASSWORD);
  return (
    <div className="login-page">
      <header className="topbar">
        <div className="topbar-inner">
          <Brand />
          <div className="login-header-actions">
            <span className="login-access-label">Team access</span>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="login-layout">
        <div className="login-intro">
          <p className="eyebrow">Team workspace</p>
          <h1>ConferenceX,<br />behind the scenes<span className="heading-period">.</span></h1>
          <p className="page-description">The workspace for the team bringing ConferenceX to life. Registrations, payments and sales, in one place.</p>
          <p className="login-context">UofT AI <span aria-hidden="true">/</span> ConferenceX operations</p>
        </div>
        <section className="login-card" aria-labelledby="login-heading">
          <p className="eyebrow">Internal workspace</p>
          <h2 id="login-heading">Welcome back.</h2>
          <p className="page-description">Sign in with your team&apos;s shared ops password.</p>
          {!configured && <div className="notice notice-info"><p>Set OPS_PASSWORD in .env.local and restart the app to enable login. Supabase can be connected later.</p></div>}
          <LoginSubmit initialError={error} configured={configured} />
          <p className="login-footer">For the ConferenceX team. Registration, tickets and check-in are managed in Zeffy.</p>
        </section>
      </main>
      <footer className="login-page-footer"><span>UofT AI · ConferenceX</span><span>Built for the people behind the event.</span></footer>
    </div>
  );
}
