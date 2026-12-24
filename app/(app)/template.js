'use client';
import { motion } from 'motion/react';

// Each navigation remounts the template, giving a short, interruptible page entrance.
// `data-page` lets the loading screen see when the page inside is ready.
export default function Template({ children }) {
  return (
    <motion.div data-page initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  );
}
