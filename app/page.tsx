import GoalCalculator from './goal-calculator';
export default function Home() {
  return (
    <main>
      <header><span className="brand">ÉDITHEOS</span><span>Votre espace d’écriture</span></header>
      <section aria-labelledby="title">
        <p className="eyebrow">L’ATELIER</p>
        <h1 id="title">Votre histoire mérite<br />de devenir un livre.</h1>
        <p className="intro">Un espace pour organiser vos idées, écrire chapitre après chapitre et avancer avec un accompagnement éditorial.</p>
        <aside aria-label="État du développement">
          <strong>Application en construction</strong>
          <p>Cette première version pose le socle technique. Le compte de démonstration est disponible. L’éditeur et la sauvegarde du manuscrit restent en développement.</p>
        </aside>
      </section>
      <a href="/compte">Accéder à mon compte</a>
      <GoalCalculator />
      <footer>L’Atelier by Editheos</footer>
    </main>
  );
}
