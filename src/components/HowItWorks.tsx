import { motion } from 'motion/react';
import { HOW_IT_WORKS_STEPS } from '../data/learningContent';

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="scroll-mt-16 bg-[#FFFFFF] py-20 sm:py-24 lg:py-28"
    >
      <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: EASE_OUT }}
          className="max-w-[540px]"
        >
          <h2
            id="how-it-works-heading"
            className="font-display text-[24px] font-semibold tracking-[-0.025em] text-[#111827] sm:text-[28px]"
          >
            How it works
          </h2>
          <p className="mt-3 text-[15px] leading-[1.6] text-[#4B5563] sm:text-[16px]">
            A focused rhythm designed around active reasoning rather than passive
            answers.
          </p>
        </motion.div>

        <ol className="mt-12 grid grid-cols-1 divide-y divide-[#ECEEF2] border-t border-[#E5E7EB] md:mt-14 md:grid-cols-3 md:divide-x md:divide-y-0">
          {HOW_IT_WORKS_STEPS.map((step, idx) => (
            <motion.li
              key={step.index}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.36,
                delay: idx * 0.05,
                ease: EASE_OUT,
              }}
              className="py-8 md:px-8 md:py-10 first:pt-8 md:first:pl-0 md:last:pr-0"
            >
              <span className="font-mono text-[13px] font-medium tabular-nums text-[#465685]">
                {step.index}
              </span>
              <h3 className="mt-4 font-display text-[19px] font-semibold tracking-[-0.015em] text-[#111827]">
                {step.title}
              </h3>
              <p className="mt-2.5 text-[15px] leading-[1.65] text-[#4B5563]">
                {step.description}
              </p>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
