import { format, isValid, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
export function displayDate(value: string | null | undefined, withTime = false) {
  if (!value) return 'Non renseignée';
  const date = parseISO(value);
  return isValid(date) ? format(date, withTime ? "d MMMM yyyy 'à' HH:mm" : 'd MMMM yyyy', { locale: fr }) : 'Date indisponible';
}
