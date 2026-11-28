import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DSU Dashboard",
  description: "DSU Platinum Analytics Dashboard",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col">
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('dsu-theme');if(t==='light')document.documentElement.setAttribute('data-theme','light')}catch(e){}`,
          }}
        />
        {children}
      </body>
    </html>
  );
}
