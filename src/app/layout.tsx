import type { Metadata } from "next";
import { texts } from "@/texts/cs";
import "./globals.css";

export const metadata: Metadata = {
  title: texts.app.title,
  description: texts.app.description,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="cs">
      <body>
        {children}
        <footer>{texts.app.demoNotice}</footer>
      </body>
    </html>
  );
}
