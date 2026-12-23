export function GoogleLogo({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function OutlookLogo({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="7" y="4" width="14" height="16" rx="2.5" fill="#28A8EA" />
      <path
        fill="#0078D4"
        d="M7 10.2V17.5A2.5 2.5 0 0 0 9.5 20h9A2.5 2.5 0 0 0 21 17.5v-7.3l-7 4.4-7-4.4z"
      />
      <path
        fill="#50D9FF"
        d="M9.5 4h9A2.5 2.5 0 0 1 21 6.5v1.6l-7 4.4-7-4.4V6.5A2.5 2.5 0 0 1 9.5 4z"
      />
      <rect x="2" y="6.5" width="11" height="11" rx="2.2" fill="#0364B8" />
      <path
        fill="#FFFFFF"
        d="M7.5 9.1c-1.56 0-2.65 1.21-2.65 2.9 0 1.7 1.09 2.9 2.65 2.9 1.56 0 2.65-1.2 2.65-2.9 0-1.69-1.09-2.9-2.65-2.9zm0 4.65c-.82 0-1.36-.7-1.36-1.75s.54-1.75 1.36-1.75 1.36.7 1.36 1.75-.54 1.75-1.36 1.75z"
      />
    </svg>
  );
}
