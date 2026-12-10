export type ProviderId =
  | "vercel"
  | "cloudflare"
  | "akamai"
  | "fastly"
  | "cloudfront"
  | "aws"
  | "google"
  | "github"
  | "netlify"
  | "shopify"
  | "azure"
  | "fly"
  | "render"
  | "squarespace"
  | "wix"
  | "imperva"
  | "bunny";

export interface ProviderInfo {
  id: ProviderId;
  name: string;
}

export function ProviderMark({ provider }: { provider: ProviderInfo }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#525252]"
      title={`Served via ${provider.name}`}
    >
      <ProviderSvg id={provider.id} />
      <span>{provider.name}</span>
    </span>
  );
}

function ProviderSvg({ id }: { id: ProviderId }) {
  switch (id) {
    case "vercel":
      return (
        // Official Vercel triangle asset per vercel.com/design.md
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="https://py8fhxnkzwtsqdo9.public.blob.vercel-storage.com/p/vercel-logo.svg"
          alt=""
          aria-hidden="true"
          width={12}
          height={12}
          className="h-3 w-3 shrink-0"
        />
      );

    case "cloudflare":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" fill="none">
          <path
            d="M16.5 16.5H6.2a3.2 3.2 0 0 1-.4-6.38A4.6 4.6 0 0 1 14.6 9a3.4 3.4 0 0 1 1.9 6.23"
            fill="#F38020"
          />
          <path
            d="M18.6 11.4a2.7 2.7 0 0 0-1.6.52 3.4 3.4 0 0 1 .4 4.58h1.5a2.55 2.55 0 0 0-.3-5.1Z"
            fill="#FAAE40"
          />
        </svg>
      );

    case "akamai":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" fill="none">
          <path
            d="M19.5 16.2A8.5 8.5 0 1 1 14.8 4.1a6.4 6.4 0 0 0-3.2 12.1h7.9Z"
            fill="#009BDE"
          />
          <path
            d="M17.2 8.2a5.5 5.5 0 0 0-8.6 3.5c1.1-1.9 3.6-2.9 6.2-2.2 1.2.3 2.1.9 2.9 1.6a5.4 5.4 0 0 0-.5-2.9Z"
            fill="#009BDE"
          />
        </svg>
      );

    case "fastly":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" fill="none">
          <circle cx="12" cy="13" r="7.2" stroke="#FF282D" strokeWidth="2.4" />
          <path d="M12 9.2V13l2.6 1.5" stroke="#FF282D" strokeWidth="2" strokeLinecap="round" />
          <path d="M9.5 3.8h5" stroke="#FF282D" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case "cloudfront":
    case "aws":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" fill="none">
          <path
            d="M4.5 14.8c2.7 2 6.4 2.8 10.2 2.2 2.2-.3 4.1-1.1 5.3-2"
            stroke="#FF9900"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path
            d="M17.6 13.7l2.9.9-.8 2.8"
            stroke="#FF9900"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M6.8 11.4 9 6h1.6l2.2 5.4h-1.4l-.4-1.2H8.6l-.4 1.2H6.8Zm2.2-2.3h1.6L9.8 7.1 9 9.1Z"
            fill="#232F3E"
          />
          <path
            d="M13.5 11.4 14.7 6h1.3l.7 3.5L17.6 6h1.2l-1.5 5.4h-1.3l-.7-3.4-.7 3.4h-1.1Z"
            fill="#232F3E"
          />
        </svg>
      );

    case "google":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
          <path
            d="M21.35 11.1H12v3.2h5.35c-.25 1.4-1.65 4.1-5.35 4.1a5.8 5.8 0 0 1 0-11.6c1.65 0 2.75.7 3.4 1.3l2.3-2.25A9.1 9.1 0 0 0 12 3a9 9 0 1 0 0 18c5.2 0 8.65-3.65 8.65-8.8 0-.6-.05-1.05-.3-1.1Z"
            fill="#4285F4"
          />
        </svg>
      );

    case "github":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" fill="#171717">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 2.2a9.8 9.8 0 0 0-3.1 19.1c.49.09.67-.21.67-.47v-1.66c-2.73.59-3.3-1.32-3.3-1.32-.45-1.14-1.09-1.44-1.09-1.44-.89-.61.07-.6.07-.6.98.07 1.5 1.01 1.5 1.01.87 1.5 2.29 1.07 2.85.82.09-.63.34-1.07.62-1.31-2.18-.25-4.47-1.09-4.47-4.85 0-1.07.38-1.95 1.01-2.64-.1-.25-.44-1.25.1-2.6 0 0 .82-.26 2.7 1.01a9.4 9.4 0 0 1 4.92 0c1.88-1.27 2.7-1.01 2.7-1.01.54 1.35.2 2.35.1 2.6.63.69 1.01 1.57 1.01 2.64 0 3.77-2.3 4.6-4.49 4.84.35.31.67.91.67 1.84v2.72c0 .26.18.57.68.47A9.8 9.8 0 0 0 12 2.2Z"
          />
        </svg>
      );

    case "netlify":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" fill="none">
          <path
            d="M12 2.5 21.5 12 12 21.5 2.5 12 12 2.5Z"
            stroke="#00C7B7"
            strokeWidth="2.1"
          />
          <path d="M8.5 12h7M12 8.5v7" stroke="#00C7B7" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case "shopify":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" fill="none">
          <path
            d="M17.5 6.4c-.02-.14-.14-.22-.25-.22s-2.2-.04-2.2-.04-1.75-1.7-1.92-1.87c-.18-.18-.52-.12-.66-.08l-.92.28C11.1 3.3 10.2 2.5 9.1 2.5c-.06 0-.12 0-.18.01C8.55 2.08 8.08 1.9 7.65 1.9 5.5 1.9 4.5 4.55 4.2 5.9l-1.9.59c-.58.18-.6.2-.68.75L.5 18.8 14.3 21.5l7.2-1.56-4-13.54Z"
            fill="#95BF47"
          />
        </svg>
      );

    case "azure":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" fill="none">
          <path d="M13.2 3.5 5.4 18.5h4.2l1.6-3.2h6.3l1.4 3.2h3.7L15.4 3.5h-2.2Z" fill="#0078D4" />
        </svg>
      );

    case "fly":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" fill="none">
          <path
            d="M12 3.2c3.2 0 5.8 2.6 5.8 5.8 0 4.2-5.8 11.2-5.8 11.2S6.2 13.2 6.2 9c0-3.2 2.6-5.8 5.8-5.8Z"
            fill="#7B3FE4"
          />
          <circle cx="12" cy="9" r="2.2" fill="#FFFFFF" />
        </svg>
      );

    case "render":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" fill="#171717">
          <path d="M12 3a9 9 0 0 0-9 9h6a3 3 0 1 1 3 3v6a9 9 0 1 0 0-18Z" />
        </svg>
      );

    case "squarespace":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" fill="none">
          <path
            d="M17.8 7.5a3.7 3.7 0 0 0-5.2 0l-5.1 5.1a3.7 3.7 0 0 0 5.2 5.2l3.6-3.6"
            stroke="#171717"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M6.2 16.5a3.7 3.7 0 0 0 5.2 0l5.1-5.1a3.7 3.7 0 0 0-5.2-5.2L7.7 9.8"
            stroke="#171717"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );

    case "wix":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" fill="none">
          <path
            d="M3.5 7.5 6.2 16.5 8.9 9.8 11.6 16.5 14.3 7.5M17 7.5v9M20.5 7.5l-3.5 9"
            stroke="#171717"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "imperva":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" fill="none">
          <path
            d="M12 3 4.5 6.2v5.4c0 4.6 3.2 8.2 7.5 9.4 4.3-1.2 7.5-4.8 7.5-9.4V6.2L12 3Z"
            fill="#1D4ED8"
          />
        </svg>
      );

    case "bunny":
      return (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" fill="none">
          <path
            d="M7 4c1.4 0 2.7 2.2 3.2 5 .6-2.8 1.9-5 3.3-5 1.2 0 1.9 1.6 1.6 4.1 1.6.9 2.7 2.6 2.7 4.7 0 3.2-2.6 5.7-6.3 5.7S5.2 16 5.2 12.8c0-1.9.9-3.5 2.2-4.5C6.4 5.9 5.9 4 7 4Z"
            fill="#FF6B00"
          />
        </svg>
      );
  }
}
