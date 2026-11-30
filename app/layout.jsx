import "./globals.css";

export const metadata = {
  title: "Retrieve — Good work, found again",
  description: "Find information in your documents. Verify it against the original. Reuse it with context.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
