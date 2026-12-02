"use client";

import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Row } from "./database.types";
import { supabase } from "./supabase";

export type Profile = Row<"profiles">;

interface AuthState {
  readonly loading: boolean;
  readonly session: Session | null;
  readonly profile: Profile | null;
}

const AuthContext = createContext<AuthState>({ loading: true, session: null, profile: null });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ loading: true, session: null, profile: null });

  useEffect(() => {
    let active = true;
    const load = async (session: Session | null) => {
      if (!session) {
        if (active) setState({ loading: false, session: null, profile: null });
        return;
      }
      const { data } = await supabase.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
      if (active) setState({ loading: false, session, profile: data });
    };
    supabase.auth.getSession().then(({ data }) => load(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "TOKEN_REFRESHED") void load(session);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
