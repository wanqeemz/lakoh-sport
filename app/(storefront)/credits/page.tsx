// HALAMAN KREDIT: pembangun sistem dan sumber model 3D yang digunakan.
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Lakoh Sport",
};

const DEVELOPER = {
  name: "Wan Muhammad Haqim Bin Wan Muhammad Ridzuan",
  role: "Website & 3D developer",
  faculty: "Fakulti Sains Komputer dan Teknologi Maklumat (FSKTM)",
  university: "Universiti Tun Hussein Onn Malaysia (UTHM)",
};

// Attribution required by the CC BY 4.0 licence of the original 3D models
// (the authors' names must stay; the adaptation is credited to the developer).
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
    <main className="mx-auto max-w-3xl space-y-8 px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight">Credits</h1>

      <section className="space-y-3">
        <h2 className="font-semibold">Website &amp; 3D development</h2>
        <div className="rounded-lg border border-brand/40 bg-brand/[.06] p-5">
          <p className="text-lg font-semibold">{DEVELOPER.name}</p>
          <p className="mt-0.5 text-sm font-medium text-brand-strong">{DEVELOPER.role}</p>
          <p className="mt-3 text-sm text-muted-foreground">
            Student, {DEVELOPER.faculty}
            <br />
            {DEVELOPER.university}
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            Designed and built the Lakoh Sport website, the 3D jersey designer and its jersey 3D models.
          </p>
        </div>
      </section>

      {/* Required by the CC BY 4.0 licence of the source models: keep this line while they are used. */}
      <p className="text-[11px] leading-relaxed text-muted-foreground/70">
        3D jersey models based on{" "}
        {MODELS.map((model, index) => (
          <span key={model.url}>
            {index > 0 && " and "}
            <a href={model.url} target="_blank" rel="noreferrer" className="underline">
              “{model.title}”
            </a>{" "}
            by {model.author}
          </span>
        ))}
        ,{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline">
          CC BY 4.0
        </a>
        ; adapted (recoloured, re-mapped, simplified and split into pattern pieces).
      </p>

      <Link href="/jersey-designer" className="text-sm underline">
        Back to the jersey designer
      </Link>
    </main>
  );
}
