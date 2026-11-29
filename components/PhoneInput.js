"use client";

// A phone number box that formats as you type: 2145550123 -> (214) 555-0123.
// US numbers only, so a pasted "+1 214 555 0123" becomes "(214) 555-0123" too.
// The form still submits the formatted text; the server strips it back to digits.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatPartialPhone, nationalDigits } from "@/lib/phone";

const countDigits = (s) => (String(s).match(/\d/g) || []).length;

/** Position in `formatted` just after its `n`-th digit (or the end). */
function caretAfterDigits(formatted, n) {
  if (n <= 0) return formatted.startsWith("(") ? 1 : 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i]) && ++seen === n) return i + 1;
  }
  return formatted.length;
}

export default function PhoneInput({ defaultValue = "", ...props }) {
  const initial = formatPartialPhone(nationalDigits(defaultValue));
  const [value, setValue] = useState(initial);
  const ref = useRef(null);
  const caret = useRef(null);

  // Keep the cursor next to the digit you were editing, instead of jumping to the end.
  useLayoutEffect(() => {
    if (caret.current != null && ref.current === document.activeElement) {
      ref.current.setSelectionRange(caret.current, caret.current);
    }
    caret.current = null;
  }, [value]);

  // form.reset() (after "Add student" succeeds) should clear this box too.
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const onReset = () => setValue(initial);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [initial]);

  function handleChange(e) {
    const raw = e.target.value;
    const cursor = e.target.selectionStart ?? raw.length;
    let digits = nationalDigits(raw);
    let digitsBeforeCursor = countDigits(raw.slice(0, cursor));

    // Backspacing over ")", " " or "-" removes no digit, so the formatting would just
    // come straight back. Remove the digit in front of it instead.
    const deletedOnlyFormatting =
      raw.length < value.length && digits === nationalDigits(value) && e.nativeEvent?.inputType === "deleteContentBackward";
    if (deletedOnlyFormatting && digitsBeforeCursor > 0) {
      digits = digits.slice(0, digitsBeforeCursor - 1) + digits.slice(digitsBeforeCursor);
      digitsBeforeCursor -= 1;
    }

    // A pasted "+1..." or "1..." had its country code dropped; don't count it for the cursor.
    const rawDigits = countDigits(raw);
    if (rawDigits === 11 && raw.replace(/\D/g, "").startsWith("1")) digitsBeforeCursor = Math.max(0, digitsBeforeCursor - 1);

    const formatted = formatPartialPhone(digits);
    caret.current = caretAfterDigits(formatted, Math.min(digitsBeforeCursor, digits.length));
    setValue(formatted);
  }

  return (
    <input
      ref={ref}
      type="tel"
      inputMode="tel"
      autoComplete="tel-national"
      placeholder="(972) 555-0123"
      {...props}
      value={value}
      onChange={handleChange}
    />
  );
}
