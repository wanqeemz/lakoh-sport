// HALAMAN TERMA & SYARAT: polisi pesanan, bayaran, penghantaran, pemulangan dan tempahan padang.
import type { Metadata } from "next";
import Link from "next/link";
import { ScrollText } from "lucide-react";

export const metadata: Metadata = {
  title: "Lakoh Sport",
  description: "Terms for shopping, custom jerseys, delivery and pitch bookings at Lakoh Sport.",
};

/*
 * Store details used in the terms. Review every section with your own policy
 * (and a legal adviser if needed) before going live.
 */
const STORE = {
  name: "Lakoh Sport",
  lastUpdated: "23 November 2026",
  // Days after delivery to ask about a faulty or wrong ready-made item.
  returnDays: 7,
  // Shown in "Contact us". Leave empty to point customers to My Account instead.
  contactEmail: "",
  contactPhone: "",
};

const SECTIONS = [
  {
    id: "orders",
    title: "1. Orders and prices",
    body: [
      "All prices are in Malaysian Ringgit (RM). The price you pay is the one shown at checkout, including the delivery charge.",
      "Placing an order is an offer to buy. Your order is confirmed once payment has been verified.",
      "Custom jerseys are priced by quantity: the more custom jerseys in one order, the lower the price per jersey, as shown in the designer and the cart.",
      "We may cancel an order if an item is out of stock or a price was shown wrongly. If you have already paid, we will refund you in full.",
    ],
  },
  {
    id: "payment",
    title: "2. Payment",
    body: [
      "Payments are processed by Stripe. We do not see or store your card or wallet details.",
      "Unpaid orders can be paid later from My Account > My Orders. Production and delivery only start after payment is confirmed.",
    ],
  },
  {
    id: "custom",
    title: "3. Custom jerseys",
    body: [
      "You are responsible for checking your design before paying, including player names, numbers, sizes, colours and the position of logos.",
      "You confirm that you own, or have permission to use, every logo, image and name you upload. We may refuse designs that are offensive or infringe someone else's rights.",
      "Colours on screen can look slightly different from the printed fabric. The 3D preview and template show the design, not an exact colour match.",
      "Unpaid orders can be edited freely. After payment you can still adjust the design, names, numbers and sizes until production starts, but the number of jerseys stays the same.",
      "Because each custom jersey is made for you, custom jerseys cannot be returned or exchanged unless they are faulty or differ from your approved design.",
    ],
  },
  {
    id: "delivery",
    title: "4. Delivery",
    body: [
      "We deliver within Malaysia. The delivery charge depends on the delivery zone (Peninsular Malaysia, or Sabah, Sarawak and Labuan) and the parcel weight, and is shown at checkout before you pay.",
      "Please give a complete address and a phone number the courier can reach. If a parcel is returned because of a wrong address or failed delivery, re-delivery may be charged.",
      "Delivery times are estimates from the courier. Once shipped, the courier and tracking number appear on your order.",
    ],
  },
  {
    id: "cancellations",
    title: "5. Cancellations, returns and refunds",
    body: [
      "You can cancel an order yourself while it is unpaid and has not been shipped, from your order page.",
      "To cancel a paid order, contact us as soon as possible. Orders already in production or shipped may not be cancellable.",
      `For ready-made items (jerseys, pants, socks and accessories), contact us within ${STORE.returnDays} days of delivery if an item is faulty, damaged or not what you ordered. Items must be unused, with tags.`,
      "Approved refunds are paid back through the original payment method or by bank transfer.",
    ],
  },
  {
    id: "bookings",
    title: "6. Football pitch bookings",
    body: [
      "A booking holds your time slot for a short time while you pay. The slot is only confirmed after payment is verified; unpaid bookings expire and the slot is released.",
      "Unpaid bookings can be cancelled from My Account before the session starts. For paid bookings, contact us about changes or refunds.",
      "Please follow the facility's rules and arrive on time. Time lost by arriving late is not refunded.",
    ],
  },
  {
    id: "privacy",
    title: "7. Your information",
    body: [
      "We use your name, email, phone and address to process orders and bookings, deliver your items and contact you about them.",
      "We share delivery details only with the courier, and payment details only with Stripe. We do not sell your information.",
      "You can update your name and password in My Account at any time.",
    ],
  },
  {
    id: "general",
    title: "8. General",
    body: [
      "We may update these terms. The version shown when you place an order applies to that order.",
      "These terms are governed by the laws of Malaysia.",
    ],
  },
];

// Komponen utama halaman terma.
export default function TermsPage() {
  return (
    <main className="w-full">
      <section className="bg-stadium">
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-[.18em] text-brand">
            <ScrollText className="size-5" /> {STORE.name}
          </p>
          <h1 className="text-display text-5xl font-extrabold sm:text-6xl">Terms &amp; Conditions</h1>
          <p className="mt-3 text-ink-muted">Last updated {STORE.lastUpdated}</p>
        </div>
      </section>

      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Sections" className="h-fit space-y-1 text-sm lg:sticky lg:top-24">
          {SECTIONS.map((section) => (
            <a key={section.id} href={`#${section.id}`} className="block rounded-md px-2 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
              {section.title}
            </a>
          ))}
          <a href="#contact" className="block rounded-md px-2 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
            9. Contact us
          </a>
        </nav>

        <div className="space-y-6">
          <p className="leading-7 text-muted-foreground">
            These terms apply when you shop, design custom jerseys or book a football pitch with {STORE.name}. By placing an order or a
            booking, you agree to them.
          </p>
          {SECTIONS.map((section) => (
            <section key={section.id} id={section.id} className="scroll-mt-24 rounded-2xl border bg-card p-6 shadow-sm">
              <h2 className="font-heading text-2xl font-bold uppercase">{section.title}</h2>
              <ul className="mt-3 space-y-2.5">
                {section.body.map((line) => (
                  <li key={line} className="flex gap-3 leading-7 text-muted-foreground">
                    <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-brand-strong" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <section id="contact" className="bg-stadium scroll-mt-24 rounded-2xl p-6">
            <h2 className="font-heading text-2xl font-bold uppercase">9. Contact us</h2>
            <p className="mt-3 leading-7 text-ink-muted">
              Questions about an order, a booking or these terms?{" "}
              {STORE.contactEmail || STORE.contactPhone ? (
                <>
                  Reach us{" "}
                  {STORE.contactEmail && (
                    <a href={`mailto:${STORE.contactEmail}`} className="text-brand underline underline-offset-4">
                      {STORE.contactEmail}
                    </a>
                  )}
                  {STORE.contactEmail && STORE.contactPhone && " or "}
                  {STORE.contactPhone && <span className="text-ink-foreground">{STORE.contactPhone}</span>}.
                </>
              ) : (
                <>
                  Contact us with your order number from{" "}
                  <Link href="/profile/orders" className="text-brand underline underline-offset-4">
                    My Orders
                  </Link>
                  .
                </>
              )}
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
