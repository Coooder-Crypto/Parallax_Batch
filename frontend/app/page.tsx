import JobsTable from "./jobs-table";

export default function HomePage() {
  return (
    <main className="page">
      <header className="hero">
        <div>
          <p className="eyebrow">Batch console for Parallax</p>
          <h1>Ship file batches through your local node</h1>
          <p className="lede">
            Queue directories, send them to Parallax, and watch tasks finish in real time without
            leaving your machine.
          </p>
        </div>
        <div className="capsule">Local-first · Works offline with your cluster</div>
      </header>
      <JobsTable />
    </main>
  );
}
