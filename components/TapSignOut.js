"use client";

// The Sign out button on the /tap page. It stays greyed out until the student checks
// "I have cleaned my area" (the server checks the box too).

import { useState } from "react";
import ActionForm from "@/components/ActionForm";

export default function TapSignOut({ action }) {
  const [cleaned, setCleaned] = useState(false);
  return (
    <ActionForm action={action}>
      <label className="clean-check">
        <input type="checkbox" name="cleaned" value="yes" required checked={cleaned} onChange={(e) => setCleaned(e.target.checked)} />
        <span>
          <strong>I have cleaned my area</strong>
          <span className="muted small">Tools put away, bench cleared, trash thrown out.</span>
        </span>
      </label>
      <button className="btn signout" type="submit" disabled={!cleaned}>
        Sign out
      </button>
    </ActionForm>
  );
}
