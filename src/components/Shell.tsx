"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useAuth, type Profile } from "../lib/auth";
import { supabase } from "../lib/supabase";
import { SignIn } from "./SignIn";

/** Header + sign-in gate. Children render only for a signed-in user with a profile. */
export function Shell({ children }: { children: (profile: Profile) => ReactNode }) {
  const { loading, session, profile } = useAuth();
  if (loading) return <p className="center muted">Loading…</p>;
  if (!session) return <SignIn />;
  if (!profile) return <p className="center">Your profile could not be loaded. Try signing out and in again.</p>;
  return (
    <>
      <header className="topbar">
        <Link href="/" className="brand">
          Automata Auto-Grader
        </Link>
        <span className="muted">
          {profile.display_name || profile.email} · {profile.role}
        </span>
        <button className="link" onClick={() => supabase.auth.signOut()}>
          Sign out
        </button>
      </header>
      <main className="page">{children(profile)}</main>
    </>
  );
}
