import { Bone, Loading } from "@/components/Skeleton";

export default function ProdutoLoading() {
  return (
    <Loading>
      <div className="container-dua py-6 sm:py-10 grid md:grid-cols-2 gap-6 md:gap-12">
        <div className="flex flex-col gap-3">
          <Bone className="aspect-[4/5] rounded-[24px]" />
          <div className="flex gap-2">{[0, 1, 2, 3].map((k) => <Bone key={k} className="w-20 aspect-[4/5]" />)}</div>
        </div>
        <div className="flex flex-col gap-4">
          <Bone className="h-4 w-24" />
          <Bone className="h-10 w-4/5" />
          <Bone className="h-8 w-40" />
          <Bone className="h-4 w-56" />
          <div className="flex gap-2 mt-2">{[0, 1, 2].map((k) => <Bone key={k} className="w-9 h-9 rounded-full" />)}</div>
          <div className="flex gap-2">{[0, 1, 2, 3].map((k) => <Bone key={k} className="w-12 h-12" />)}</div>
          <Bone className="h-12 w-full rounded-full mt-2" />
        </div>
      </div>
    </Loading>
  );
}
