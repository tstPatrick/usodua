import { Bone, Loading } from "@/components/Skeleton";

export default function PainelLoading() {
  return (
    <Loading>
      <div className="flex flex-col gap-5 max-w-6xl">
        <Bone className="h-10 w-48" />
        <Bone className="h-11 w-full max-w-md" />
        {[0, 1, 2, 3, 4].map((k) => (
          <div key={k} className="card p-3 flex items-center gap-3">
            <Bone className="w-14 h-16 shrink-0" />
            <div className="flex-1 flex flex-col gap-2"><Bone className="h-4 w-2/3" /><Bone className="h-3 w-1/3" /></div>
          </div>
        ))}
      </div>
    </Loading>
  );
}
