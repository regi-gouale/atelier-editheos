import EditorialWorkspace from './workspace';
import './editorial.css';
export default function Page() {
  return <main className="editorial"><header><a href="/compte">Mon compte et mon manuscrit</a><span>L’ATELIER · REVUE</span></header>
    <h1>Avançons chapitre par chapitre</h1><EditorialWorkspace /></main>;
}
