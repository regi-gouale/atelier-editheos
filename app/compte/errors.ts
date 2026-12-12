const messages: Record<string,string> = {
 REVISION_CONFLICT:'La version enregistrée a changé. Rechargez et comparez avant de réessayer.',
 MUTATION_CONFLICT:'Cette demande de reprise ne correspond plus à son contenu initial.',
 TEXT_REQUIRED:'Enregistrez un texte non vide avant cette action.',
 TRANSITION_NOT_ALLOWED:'Ce changement de statut n’est pas autorisé à cette étape.',
 REVIEW_THREADS_PENDING:'Des fils restent ouverts ou attendent l’examen de l’éditeur.',
 REVIEW_ANCHOR_PENDING:'L’éditeur doit examiner les ancres sur la version courante.',
 FORBIDDEN:'Cette action est réservée à l’autre participant habilité.',
 NOT_FOUND:'Ce projet ou cette affectation n’est plus accessible.',
 ANCHOR_INVALID:'Sélectionnez un passage dans la version de texte affichée.',
 REASON_REQUIRED:'Renseignez un motif ou un constat de résolution.',
 TREATMENT_RESPONSE_REQUIRED:'Expliquez le traitement global et répondez ou signalez le traitement de chaque fil ouvert sur cette version.',
 THREAD_ALREADY_CLOSED:'Ce fil est déjà traité. Une réouverture motivée est nécessaire.',
 THREAD_CLOSED_OR_EMPTY:'Renseignez une réponse et vérifiez que le fil est ouvert.',
 TARGET_REQUIRED:'Définissez un objectif personnel positif dans Mon livre avant le planning.',
 INVALID_COMMAND:'Vérifiez les champs et les dates saisis.',
};
export const explainError=(code:string)=>messages[code]??'L’action n’a pas pu être confirmée. Réessayez après actualisation.';
