import Account from './account';
export default function AccountPage() {
  return <main><header><a className="brand" href="/">ÉDITHEOS</a><span>L’Atelier</span></header>
    <section aria-labelledby="account-title"><h1 id="account-title">Votre compte</h1>
      <p>Démonstration : utilisez uniquement des données fictives. Aucun courriel n’est envoyé.</p>
      <p><a href="/editorial">Ouvrir mon espace de revue éditoriale</a></p>
      <Account />
    </section><footer>L’Atelier by Editheos</footer></main>;
}
