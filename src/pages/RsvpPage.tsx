import { Layout } from "../components/Layout";
import { RsvpContent } from "../components/RsvpContent";

export function RsvpPage() {
  return (
    <Layout>
      <main className="bg-ivory pb-14 pt-28">
        <RsvpContent />
      </main>
    </Layout>
  );
}
