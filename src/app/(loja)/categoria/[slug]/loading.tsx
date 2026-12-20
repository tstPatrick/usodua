import { Bone, CardGridSkeleton, Loading } from "@/components/Skeleton";

export default function CategoriaLoading() {
  return (
    <Loading>
      <div className="container-dua py-8 sm:py-12">
        <div className="flex gap-2 overflow-hidden pb-3">
          {[64, 88, 76, 96, 72].map((w) => <Bone key={w} className="h-10 shrink-0 rounded-full" style={{ width: w }} />)}
        </div>
        <div className="mt-6 mb-6 flex flex-col gap-2">
          <Bone className="h-11 w-56" />
          <Bone className="h-4 w-24" />
        </div>
        <CardGridSkeleton />
      </div>
    </Loading>
  );
}
