import { Suspense } from "react";
import { ArgumentAnalyzer } from "@/components/app/argument-analyzer";
import { ProtectedRoute } from "@/components/auth/protected-route";

export default function AnalyzerPage() {
  return (
    <ProtectedRoute>
      <div className="h-full">
        <Suspense fallback={<div className="p-6 text-center text-muted-foreground">Cargando analizador...</div>}>
          <ArgumentAnalyzer />
        </Suspense>
      </div>
    </ProtectedRoute>
  );
}
