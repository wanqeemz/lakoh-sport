import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Credits | Lakoh Sport",
};

// Attribution required by the CC BY 4.0 licence of the 3D models used in the jersey designer.
const MODELS = [
  {
    title: "2W Merchandise Short Sleeve Trail Jersey",
    author: "Tineli",
    url: "https://sketchfab.com/3d-models/2w-merchandise-short-sleeve-trail-jersey-add81090351b446898a8e6f9b7a1ac18",
    use: "Round neck and sleeveless jerseys",
  },
  {
    title: "collar T-shirt model",
    author: "Grapxly",
    url: "https://sketchfab.com/3d-models/collar-t-shirt-model-eb08263e5eea447385625574adad1ff5",
    use: "Button collar (polo) jersey",
  },
];

export default function CreditsPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight">Credits</h1>
      <section className="space-y-3">
        <h2 className="font-semibold">3D models in the jersey designer</h2>
        <ul className="space-y-3 text-sm">
          {MODELS.map((model) => (
            <li key={model.url} className="rounded-lg border p-4">
              <a href={model.url} target="_blank" rel="noreferrer" className="font-medium underline">
                “{model.title}”
              </a>{" "}
              by {model.author}
              <p className="mt-1 text-muted-foreground">Used for: {model.use}</p>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">
          Licensed under{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline">
            CC BY 4.0
          </a>
          . Changes: recoloured, re-mapped, simplified and split into pattern pieces.
        </p>
      </section>
      <Link href="/jersey-designer" className="text-sm underline">
        Back to the jersey designer
      </Link>
    </main>
  );
}
