"use client";

// A <form> wired to a server action that returns { error } or { message }.
// Shows the result above the fields and disables buttons while it's saving.
//
// We submit through onSubmit + startTransition instead of <form action={...}> because
// React clears a form after its `action` runs, which would wipe what the mentor typed
// whenever there's an error (like "that code is taken").

import { startTransition, useActionState, useEffect, useRef } from "react";

export default function ActionForm({ action, children, className = "stack", resetOnSuccess = false, confirm }) {
  const [state, formAction, pending] = useActionState(action, null);
  const formRef = useRef(null);

  useEffect(() => {
    if (resetOnSuccess && state?.message) formRef.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={formRef}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      {state?.error && <div className="alert error" role="alert">{state.error}</div>}
      {state?.message && <div className="alert success" role="status">{state.message}</div>}
      <fieldset disabled={pending} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }} className="stack">
        {children}
      </fieldset>
    </form>
  );
}
