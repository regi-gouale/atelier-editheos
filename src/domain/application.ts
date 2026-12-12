import { z } from 'zod';
export const applicationFields = {
  experience: 'Quelle expérience, quel vécu ou quelle formation nourrit votre projet ?',
  motivation: 'Qu’est-ce qui vous motive à écrire ce livre ?',
  origin: 'D’où vient l’idée d’écrire ce livre ?',
  existingBooks: 'Quels livres abordent déjà ce sujet ?',
  difference: 'En quoi votre livre apportera-t-il un éclairage nouveau ?',
  message: 'Quel message souhaitez-vous transmettre au lecteur ?',
};
export const applicationSchema = z.object({ experience: z.string().max(100000), motivation: z.string().max(100000), origin: z.string().max(100000), existingBooks: z.string().max(100000), difference: z.string().max(100000), message: z.string().max(100000) }).strict();
export const emptyApplication = { experience: '', motivation: '', origin: '', existingBooks: '', difference: '', message: '' };
export type Application = z.infer<typeof applicationSchema>;
