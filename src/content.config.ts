import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// "Nội dung" — các bài học lý thuyết, thiên về WHY.
const lessons = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/lessons' }),
  schema: z.object({
    title: z.string(),
    session: z.number(),
    duration: z.string().optional(),
    summary: z.string().optional(),
    order: z.number(),
  }),
});

// "Bài giải" — lời giải chi tiết cho các lab.
const solutions = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/solutions' }),
  schema: z.object({
    title: z.string(),
    session: z.number().optional(),
    summary: z.string().optional(),
    order: z.number(),
  }),
});

export const collections = { lessons, solutions };
