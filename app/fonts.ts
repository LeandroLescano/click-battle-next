import localFont from "next/font/local";

export const tinyFont = localFont({
  src: "../public/fonts/Tiny5-Regular.woff2",
  variable: "--font-tiny5"
});

export const handjetFont = localFont({
  src: "../public/fonts/Handjet.woff2",
  variable: "--font-handjet",
  weight: "100 900"
});
