"use client";

import {useRef, useState, type FormEvent} from "react";
import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {Input} from "components-new/Input";
import {useAuth, type AuthProviders} from "contexts/AuthContext";
import {trackEvent} from "services/analytics";

import SocialButton from "./components/SocialButton";

type Entry = "lobby" | "room" | "account" | "profile";

export function EntryOptions({
  entry,
  onCancel
}: {
  entry: Entry;
  onCancel?: VoidFunction;
}) {
  const {t} = useTranslation();
  const {loading, user, signInWithProvider, signInAnonymously, createUsername} =
    useAuth();
  const field = useRef<HTMLInputElement>(null);
  const [validProfileName, setValidProfileName] = useState(false);
  const [error, setError] = useState<"length" | "taken" | "failed" | null>(
    null
  );
  const [pending, setPending] = useState<"name" | "provider" | null>(null);
  const busy = useRef(false);
  const disabled = loading || Boolean(pending);
  const guest = entry === "lobby" || entry === "room";
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled || busy.current) return;
    const trimmed = field.current?.value.trim() ?? "";
    if (trimmed.length < 3 || trimmed.length > 25) {
      setError("length");
      return;
    }
    setError(null);
    busy.current = true;
    setPending("name");
    const record = (
      outcome: "attempt" | "unavailable" | "success" | "failed"
    ) => {
      if (guest) trackEvent("guest_entry", {entry_point: entry, outcome});
    };
    record("attempt");
    try {
      const [{isUsernameAvailable}] = await Promise.all([
        import("services/user"),
        !user && guest ? signInAnonymously() : undefined
      ]);
      if (!(await isUsernameAvailable(trimmed))) {
        setError("taken");
        record("unavailable");
        return;
      }
      if (!(await createUsername(trimmed, guest))) {
        setError("failed");
        record("failed");
        return;
      }
      record("success");
    } catch {
      setError("failed");
      record("failed");
    } finally {
      busy.current = false;
      setPending(null);
    }
  };
  const login = async (provider: AuthProviders) => {
    if (disabled || busy.current) return;
    setError(null);
    busy.current = true;
    setPending("provider");
    try {
      await signInWithProvider(provider);
    } catch {
      setError("failed");
    } finally {
      busy.current = false;
      setPending(null);
    }
  };

  const invalidName = error === "length" || error === "taken";
  const alert = error === "failed" && (
    <p
      role="alert"
      className="mt-2 text-base font-bold text-red-800 dark:text-red-200"
    >
      {t("Couldn't sign in. Please try again.")}
    </p>
  );
  return (
    <>
      {entry !== "account" && (
        <form onSubmit={submit} className="min-w-0 text-start">
          <Input
            label={t("Username")}
            labelClassName="font-bold text-primary-600 dark:text-primary-100 text-lg"
            placeholder={t("e.g. BlueFlash")}
            type="text"
            inputRef={field}
            disabled={Boolean(pending) || (!guest && loading)}
            maxLength={25}
            autoComplete="nickname"
            onFocus={() => {
              void import("services/user").catch(() => {});
            }}
            className="!mt-1 min-h-11 min-w-0 text-xl font-semibold !text-primary-700 dark:!text-white placeholder:text-primary-500 dark:placeholder:text-primary-100"
            description={
              error === "taken"
                ? t("Username not available")
                : t("Username must be 3-25 characters")
            }
            descriptionClassName={
              invalidName
                ? "mt-1 text-base font-bold text-red-800 dark:text-red-200"
                : "mt-1 text-base text-primary-500 dark:text-primary-100"
            }
            data-label="username"
            aria-invalid={invalidName}
            onChange={(e) => {
              if (!guest)
                setValidProfileName(e.target.value.trim().length >= 3);
              setError(null);
            }}
          />
          {alert}
          <div className="mt-5 flex items-center justify-center gap-3 ps-1">
            {entry === "profile" && (
              <Button
                variant="outlined"
                className="px-4 py-2 text-xl"
                disabled={disabled}
                onClick={onCancel}
                type="button"
              >
                {t("Cancel")}
              </Button>
            )}
            <Button
              className="min-h-12 flex-1 px-3 py-1 text-2xl font-extrabold"
              type="submit"
              aria-busy={disabled}
              disabled={disabled || (!guest && !validProfileName)}
              loading={pending === "name"}
            >
              {entry === "lobby"
                ? t("Enter lobby")
                : entry === "room"
                  ? t("Join room")
                  : t("Choose")}
            </Button>
          </div>
        </form>
      )}
      {entry !== "profile" && (
        <div
          className={
            "text-center " +
            (guest ? "mt-6 border-t border-primary-200 pt-4" : "")
          }
        >
          <p className="mb-3 text-lg font-semibold leading-tight">
            {guest
              ? t("Or sign in to save your scores")
              : t(
                  "Log in with your account to save your name, score and more!"
                )}
          </p>
          <div className="flex flex-wrap justify-center gap-[min(1.25rem,5vw)]">
            <SocialButton
              disabled={disabled}
              variant="google"
              onClick={() => login("google")}
            />
            <SocialButton
              disabled={disabled}
              variant="github"
              onClick={() => login("github")}
            />
            <SocialButton
              disabled={disabled}
              variant="twitter-new"
              onClick={() => login("twitter")}
            />
          </div>
          {entry === "account" && alert}
        </div>
      )}
    </>
  );
}
