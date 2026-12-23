export default async function Page() {
  const { default: Probe } = await import("../probe");
  return <Probe />;
}
