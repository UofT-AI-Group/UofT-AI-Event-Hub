import Image from "next/image";
import Link from "next/link";

export default function Brand() {
  return (
    <Link className="brand" href="/ops" aria-label="UofT AI ConferenceX operations">
      <Image className="brand-mark" src="/brand/uoft-ai-mark.webp" alt="" width={30} height={30} />
      <span className="brand-name">UofT AI</span>
      <span className="brand-divider" aria-hidden="true" />
      <span className="brand-caption">ConferenceX</span>
    </Link>
  );
}
