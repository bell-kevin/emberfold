// The playable game arrives in the next change. For now the page says what is
// coming, so the build and the checks have something to run against.
export default function App() {
  return (
    <main className="screen title-sky flex items-center justify-center p-6 text-center">
      <div>
        <h1 className="text-5xl font-extrabold">Emberfold</h1>
        <p className="mt-2 text-lg">An original 3D action adventure is on its way.</p>
      </div>
    </main>
  );
}
