import { z } from 'zod';
export const language = z.enum(['c', 'cpp', 'python']);
const path = z
  .string()
  .regex(/^voj\/[a-zA-Z0-9_./-]+$/)
  .max(500)
  .refine((p) => !p.includes('..'));
const filename = z
  .string()
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/)
  .refine((s) => !s.includes('..'));
export const problemInput = z
  .object({
    code: z.string().regex(/^[A-Z]$/),
    title: z.string().trim().min(1).max(120),
    topic: z.string().trim().min(1).max(80),
    difficulty: z.enum(['Easy', 'Easy-Medium', 'Medium', 'Medium-Hard', 'Hard']),
    timeMs: z.number().int().min(100).max(5000),
    memoryMb: z.number().int().min(16).max(512),
    stackMb: z.number().int().min(1).max(128),
    outputKb: z.number().int().min(1).max(4096),
    ioMode: z.enum(['standard', 'file']),
    inputName: filename,
    outputName: z.union([filename, z.literal('')]),
    comparison: z.enum(['standard', 'strict', 'float']),
    epsilon: z.number().positive().max(0.01),
    statement: z.string().max(100000),
    pdfPath: path.nullable(),
    attachments: z.array(z.object({ name: z.string().max(100), path })).max(20),
    headers: z.array(z.string().regex(/^[\w./+-]+$/)).max(50),
    forbidden: z.array(z.string().regex(/^[A-Za-z_]\w*$/)).max(50),
    referenceCode: z.string().max(200000),
    referenceLanguage: language,
  })
  .refine((p) => p.stackMb <= p.memoryMb, { message: 'Stack cannot exceed memory limit' })
  .refine((p) => p.ioMode === 'standard' || p.outputName !== p.inputName, {
    message: 'Input and output filenames must differ',
  });
export const testInput = z.object({
  id: z.string().uuid().optional(),
  label: z.string().min(1).max(100),
  sample: z.boolean(),
  group: z.string().max(40),
  points: z.number().int().min(0).max(10000),
  input: z.string().max(100000),
  expected: z.string().max(100000),
  inputPath: path.nullable(),
  outputPath: path.nullable(),
});
export const contestInput = z
  .object({
    name: z.string().trim().min(1).max(100),
    startsAt: z.string().datetime({ offset: true }),
    endsAt: z.string().datetime({ offset: true }),
    penalty: z.number().int().min(0).max(180),
  })
  .refine((v) => new Date(v.endsAt) > new Date(v.startsAt), {
    message: 'End time must follow start time',
  });
export const judgeInput = z.object({
  problemId: z.string().uuid(),
  language,
  source: z.string().min(1).max(200000),
  origin: z.enum(['editor', 'file']).default('editor'),
  mode: z.enum(['submit', 'samples', 'custom', 'reference', 'rejudge']).default('submit'),
  customInput: z.string().max(100000).optional(),
  submissionId: z.string().uuid().optional(),
});
