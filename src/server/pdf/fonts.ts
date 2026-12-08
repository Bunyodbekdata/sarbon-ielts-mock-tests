import path from "node:path";
import { Font } from "@react-pdf/renderer";

let registered = false;

export function ensurePdfFonts() {
  if (registered) return;
  const fontsDir = path.join(process.cwd(), "src", "server", "pdf", "fonts");
  Font.register({
    family: "SarbonSans",
    fonts: [
      {
        src: path.join(fontsDir, "SarbonSans-Regular.ttf"),
        fontWeight: "normal",
      },
      {
        src: path.join(fontsDir, "SarbonSans-Bold.ttf"),
        fontWeight: "bold",
      },
    ],
  });
  registered = true;
}
