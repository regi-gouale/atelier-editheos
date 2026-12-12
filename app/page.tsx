import type { Metadata } from 'next';
import LandingAccess from './landing-access';
import './landing.css';
export const metadata: Metadata = {
  title: 'L’Atelier by Editheos — Votre livre commence ici',
  description: 'Structurez vos idées, organisez vos chapitres et suivez votre progression avec L’Atelier by Editheos, votre espace d’écriture.',
  openGraph: { title: 'L’Atelier by Editheos — Votre livre commence ici', description: 'Un espace pour structurer vos idées et avancer chapitre après chapitre.', locale: 'fr_FR', type: 'website' },
  twitter: { card: 'summary', title: 'L’Atelier by Editheos — Votre livre commence ici', description: 'Un espace pour structurer vos idées et avancer chapitre après chapitre.' },
};
export default function Home() {
  return <div className="landing">
    <a className="skip-link" href="#contenu">Aller au contenu</a>
    <header className="landing-header"><a className="landing-brand" href="/" aria-label="L’Atelier by Editheos, accueil">L’Atelier<span>BY EDITHEOS</span></a>
      <nav aria-label="Navigation principale"><a href="#methode">La méthode</a><a href="#parcours">Les parcours</a><a href="/editeur">Espace éditeur</a><a href="/compte">Mon espace <span aria-hidden="true">↗</span></a></nav></header>
    <main id="contenu">
      <section className="landing-hero" aria-labelledby="titre">
        <div><p className="eyebrow">UNE IDÉE. VOTRE VOIX. UN LIVRE.</p><h1 id="titre">Votre livre<br />commence <em>ici.</em></h1>
          <p className="intro">Donnez une structure à vos idées, avancez chapitre après chapitre et voyez votre manuscrit prendre forme.</p>
          <LandingAccess /><p className="landing-note">Version de démonstration · utilisez uniquement des données fictives.</p></div>
        <div className="landing-book" aria-hidden="true"><div className="book-rule"/><p>L’ATELIER<br /><span>by Editheos</span></p><div className="book-title">Il était une fois,<br /><em>votre livre.</em></div><div className="book-bottom">DES IDÉES AUX CHAPITRES<span>01 — ∞</span></div></div>
      </section>
      <section id="methode" className="landing-method" aria-labelledby="methode-titre"><p className="eyebrow">DE L’ENVIE À L’ÉCRITURE</p><h2 id="methode-titre">Une place pour chaque idée.<br />Un pas pour chaque jour.</h2>
        <ol className="landing-steps"><li><span>01</span><h3>Posez les bases</h3><p>Précisez votre sujet, votre intention et le lecteur auquel vous souhaitez vous adresser.</p></li><li><span>02</span><h3>Dessinez votre plan</h3><p>Organisez vos chapitres, leurs objectifs et leurs idées clés. Votre livre trouve sa structure.</p></li><li><span>03</span><h3>Écrivez, puis avancez</h3><p>Travaillez votre texte et suivez votre progression, chapitre après chapitre.</p></li></ol>
      </section>
      <section className="landing-product" aria-labelledby="produit-titre"><div><p className="eyebrow">VOTRE ESPACE D’ÉCRITURE</p><h2 id="produit-titre">Le fil de votre livre,<br />toujours à portée de main.</h2><p>Un projet, un plan, vos chapitres et votre progression réunis dans le même espace. Retrouvez votre texte pour poursuivre là où vous en étiez.</p><a href="/compte">Accéder à l’application <span aria-hidden="true">→</span></a></div>
        <figure className="landing-preview"><figcaption>Mon livre <span>Exemple fictif</span></figcaption><h3>Les chemins de traverse</h3><p>Roman · Objectif : 30 000 mots</p><div className="preview-line"><span>Volume du manuscrit</span><strong>7 500 mots</strong></div><progress value="25" max="100" aria-label="Progression illustrative : 25 %"/><p className="preview-small">25 % de l’objectif personnel</p><ol><li><span>Le départ</span><span>Écrit</span></li><li><span>La rencontre</span><span>En cours</span></li><li><span>Un autre chemin</span><span>À écrire</span></li></ol><p className="preview-small">Présentation illustrative des fonctions Mon livre, chapitres et progression du socle actuel.</p></figure>
      </section>
      <section id="parcours" className="landing-paths" aria-labelledby="parcours-titre"><p className="eyebrow">UN CADRE POUR AVANCER</p><h2 id="parcours-titre">Trouvez votre rythme.</h2><p>Les parcours de 30, 45 ou 60 jours proposent un cadre d’accompagnement pour votre écriture. Choisissez un horizon qui laisse sa place à votre quotidien.</p><div className="landing-durations" aria-label="Durées des parcours"><p><strong>30</strong> jours</p><p><strong>45</strong> jours</p><p><strong>60</strong> jours</p></div><p className="landing-note">La durée du parcours ne détermine pas les droits de votre offre. L’accompagnement dépend de l’offre retenue ; aucun parcours ne garantit un manuscrit terminé ou une publication.</p></section>
      <section className="landing-faq" aria-labelledby="faq-titre"><h2 id="faq-titre">Avant la première page.</h2><details><summary>Faut-il déjà avoir un plan ?</summary><p>Vous pouvez partir d’une idée. Commencez par préciser le sujet et le lecteur de votre livre, puis organisez les chapitres à votre rythme.</p></details><details><summary>Comment suivre ma progression ?</summary><p>L’espace personnel rassemble le volume écrit, vos objectifs et la progression des chapitres. Le calendrier vous aide à répartir l’écriture selon vos jours disponibles.</p></details><details><summary>Quel accompagnement est prévu ?</summary><p>L’accompagnement dépend de l’offre. Lorsqu’un éditeur est affecté à votre projet, les échanges et les retours sur les chapitres sont regroupés dans l’application. Les modalités commerciales seront précisées avant toute souscription.</p></details><details><summary>Puis-je essayer l’application ?</summary><p>La version de démonstration permet de créer un compte et un projet fictifs. N’y saisissez pas de manuscrit réel. L’inscription ne souscrit aucune offre payante.</p></details></section>
      <section className="landing-closing" aria-labelledby="commencer-titre"><p className="eyebrow">LE PROCHAIN CHAPITRE VOUS APPARTIENT</p><h2 id="commencer-titre">Faites une place à votre livre.</h2><LandingAccess /></section>
    </main>
    <footer className="landing-footer"><span>L’Atelier by Editheos</span><a href="#methode">La méthode</a><a href="/compte">Accéder à mon compte</a></footer>
  </div>;
}
