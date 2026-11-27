"use client";

/** A submit button that asks "Are you sure?" first. Use inside a <form action={...}>. */
export default function ConfirmButton({ message, children, className = "btn danger", ...rest }) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
