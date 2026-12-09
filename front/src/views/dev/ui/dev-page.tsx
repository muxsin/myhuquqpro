import { DevFrame } from './dev-frame';
import { OwnerBar } from './owner-bar';

export function DevPage() {
  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-canvas">
      <OwnerBar />
      <main className="relative h-[calc(100dvh-48px)] w-full flex-1 overflow-hidden">
        <DevFrame />
      </main>
    </div>
  );
}
