import Link from "next/link";
import ThemeToggle from "./ThemeToggle";

export function Directory({ children }: { children: React.ReactNode }) {
  return <div className="contact-sheet directory">
    <header className="mast">
      <Link className="wordmark" href="/" aria-label="CarGrid home">Car<span>Grid</span></Link>
      <ThemeToggle />
    </header>
    {children}
  </div>;
}
