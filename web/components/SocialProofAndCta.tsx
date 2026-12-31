'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ChevronDown, Star } from 'lucide-react';

const TESTIMONIALS = [
  {
    name: 'Meera Deshmukh',
    role: 'Royal Threads Boutique, Pune',
    initials: 'MD',
    quote:
      'We stopped paying ₹15,000 a month for Canva freelancers. I copy a saree sale prompt, upload our phone photo in ChatGPT, and our Instagram post is ready in two minutes.',
  },
  {
    name: 'Rohan Mehta',
    role: 'Crunch Burger House, Ahmedabad',
    initials: 'RM',
    quote:
      'Our weekend BOGO burger posts doubled in engagement after switching to 1stPrompt templates. No weird AI text or messy layouts anymore.',
  },
  {
    name: 'Priya Nair',
    role: 'Glow Up Salon & Spa, Kochi',
    initials: 'PN',
    quote:
      'The ₹99 Pro plan pays for itself with a single bridal booking. Having tested prompts with exact photo lighting tips saves so much trial and error.',
  },
];

const FAQS = [
  {
    q: 'Do I need any design skills or Photoshop?',
    a: 'Not at all. Just copy any prompt from 1stPrompt, open ChatGPT or Gemini, attach your normal smartphone product photo, and paste the prompt.',
  },
  {
    q: 'How does the daily free limit work?',
    a: 'Every Free account gets 2 prompt copies per day, which automatically reset at 12:00 AM IST. Upgrade to Pro for ₹99/month to unlock unlimited copies and all Premium prompts.',
  },
  {
    q: 'Which AI tools work best with these prompts?',
    a: 'Every template is verified for ChatGPT Plus (GPT-4o / Image), Gemini Imagen, Midjourney v6, and Canva Magic Media. ChatGPT is best if you want crisp Hindi or English offer text directly inside the image.',
  },
  {
    q: 'What kind of product photo should I upload?',
    a: 'Use a sharp, front-facing photo taken in natural daylight against a plain wall or table. Avoid blurry shots, heavy indoor yellow light, or cluttered backgrounds.',
  },
  {
    q: 'Can I cancel the ₹99 Pro plan anytime?',
    a: 'Yes. There are no long-term lock-ins or hidden fees—you can switch back to the Free plan whenever you like from your Dashboard.',
  },
];

export default function SocialProofAndCta() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <>
      {/* Testimonials */}
      <section className="mx-auto w-full max-w-[1200px] px-4 py-14 sm:px-6 sm:py-16">
        <div className="mb-8 text-center">
          <h2 className="text-balance text-[26px] font-bold tracking-[-0.03em] text-[#09090B] sm:text-[30px]">
            Loved by 12,000+ Indian Small Businesses
          </h2>
          <p className="mt-2 text-[14px] text-[#71717A]">
            Boutiques, salons, cafes, and jewellers creating scroll-stopping ads
            in minutes.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {TESTIMONIALS.map((item) => (
            <article
              key={item.name}
              className="flex flex-col justify-between rounded-2xl border border-[#E4E4E7] bg-white p-5"
            >
              <div>
                <div className="flex items-center gap-0.5 text-amber-500">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className="h-3.5 w-3.5 fill-amber-400 text-amber-400"
                    />
                  ))}
                </div>
                <p className="mt-3 text-[13.5px] leading-relaxed text-[#27272A]">
                  &ldquo;{item.quote}&rdquo;
                </p>
              </div>
              <div className="mt-5 flex items-center gap-3 border-t border-[#F4F4F5] pt-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EEF2FF] text-[12px] font-bold text-[#0038FF]">
                  {item.initials}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-[#09090B]">
                    {item.name}
                  </p>
                  <p className="truncate text-[11.5px] text-[#71717A]">
                    {item.role}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* FAQ Accordion */}
      <section
        id="faq"
        className="mx-auto w-full max-w-[820px] scroll-mt-24 px-4 pb-14 sm:px-6 sm:pb-16"
      >
        <div className="mb-8 text-center">
          <h2 className="text-[26px] font-bold tracking-[-0.03em] text-[#09090B] sm:text-[30px]">
            Frequently Asked Questions
          </h2>
          <p className="mt-2 text-[14px] text-[#71717A]">
            Quick answers before you copy your first prompt.
          </p>
        </div>

        <div className="divide-y divide-[#E4E4E7] overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={faq.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[14px] font-semibold text-[#09090B] transition-colors hover:bg-[#FAFAFA]"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#71717A] transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[#0038FF]' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <p className="px-5 pb-4 text-[13.5px] leading-relaxed text-[#52525B]">
                        {faq.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      {/* Final Soft Ice-Blue CTA Banner */}
      <section className="mx-auto w-full max-w-[1200px] px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="relative overflow-hidden rounded-3xl border border-[#0038FF]/15 bg-gradient-to-br from-[#EEF2FF] via-white to-[#EEF2FF] px-6 py-12 text-center sm:px-10 sm:py-16">
          <h2 className="mx-auto max-w-2xl text-balance text-[26px] font-bold tracking-[-0.03em] text-[#09090B] sm:text-[34px]">
            Ready to transform your business social media?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-[14.5px] text-[#52525B]">
            Start copying ready-made AI prompts for free today, or unlock
            unlimited templates for just ₹99/month.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/explore"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0038FF] px-6 text-[14px] font-semibold text-white shadow-[0_8px_24px_-8px_rgba(0,56,255,0.45)] transition-colors hover:bg-[#002AD1]"
            >
              <span>Explore Prompts Now</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/#pricing"
              className="inline-flex h-11 items-center rounded-xl border border-[#E4E4E7] bg-white px-5 text-[14px] font-semibold text-[#09090B] transition-colors hover:bg-[#F4F4F5]"
            >
              View Pricing
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
