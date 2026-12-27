"use client";

import type {User} from "firebase/auth";
import dynamic from "next/dynamic";
import {useRouter} from "next/navigation";
import {useEffect, useState} from "react";

import {Loading} from "components-new/Loading";
import {useAuth} from "contexts/AuthContext";

const Dashboard = dynamic(() => import("./page-client"), {
  ssr: false,
  loading: Loading
});

const sessionTimeoutMs = 12_000;

function AccessError({retry}: {retry: () => void}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-xl text-primary-700 dark:text-primary-100">
      <p role="alert">Could not verify admin access.</p>
      <button
        type="button"
        className="min-h-11 font-bold underline"
        onClick={retry}
      >
        Try again
      </button>
    </main>
  );
}

function AwaitIdentity() {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setExpired(true), sessionTimeoutMs);
    return () => window.clearTimeout(timer);
  }, []);
  return expired ? (
    <AccessError retry={() => window.location.reload()} />
  ) : (
    <Loading />
  );
}

export default function AdminAccess() {
  const {user, loading} = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading && (!user || user.isAnonymous)) router.replace("/");
  }, [loading, router, user]);
  if (loading || !user || user.isAnonymous) return <AwaitIdentity />;
  return <Check key={user.uid} user={user} />;
}

function Check({user}: {user: User}) {
  const [status, setStatus] = useState<"waiting" | "failed" | "authorized">(
    "waiting"
  );
  const router = useRouter();
  useEffect(() => {
    if (status !== "waiting") return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      controller.abort();
      setStatus("failed");
    }, sessionTimeoutMs);
    const check = async () => {
      try {
        const token = await user.getIdToken();
        if (controller.signal.aborted) return;
        const response = await fetch("/api/admin/session", {
          method: "POST",
          cache: "no-store",
          signal: controller.signal,
          headers: {Authorization: "Bearer " + token}
        });
        if (controller.signal.aborted) return;
        if (response.status === 403) router.replace("/");
        else setStatus(response.status === 204 ? "authorized" : "failed");
      } catch {
        if (!controller.signal.aborted) setStatus("failed");
      } finally {
        window.clearTimeout(timer);
      }
    };
    void check();
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [router, user, status]);
  if (status === "failed")
    return <AccessError retry={() => setStatus("waiting")} />;
  return status === "authorized" ? <Dashboard uid={user.uid} /> : <Loading />;
}
