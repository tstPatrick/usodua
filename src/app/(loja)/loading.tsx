import { Bone, CardGridSkeleton, Loading } from "@/components/Skeleton";

export default function LojaLoading() {
  return (
    <Loading>
      <div className="container-dua py-8 sm:py-12 flex flex-col gap-6">
        <Bone className="h-10 w-2/3 max-w-sm" />
        <CardGridSkeleton count={4} />
      </div>
    </Loading>
  );
}
