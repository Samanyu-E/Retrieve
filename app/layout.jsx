import "./globals.css";

export const metadata = {
  title: "Retrieve — Good work, found again",
  description: "Find the exact slide. Keep its context. Reuse work with confidence.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
