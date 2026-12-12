import { cleanInput, actionError } from "../domain/management";
import {
  collection,
  doc,
  getDocsFromServer,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { db, auth, deadline } from "./firebase";
import { validate, type Input, type Closure } from "../domain/rules";
export async function listAdmin() {
  const s = await deadline(getDocsFromServer(collection(db, "closures")));
  return s.docs.map((d) => {
    const x = d.data();
    for (const k of ["start", "end", "createdAt", "modifiedAt", "verifiedAt"])
      x[k] = x[k]?.toMillis?.() ?? null;
    return { ...x, id: d.id } as Closure;
  });
}
export type Operation = {
  id: string;
  closureId: string;
  version: number;
  action: "create" | "edit" | "approve" | "reject" | "close" | "delete";
  input?: Input;
  reason?: string;
};
export async function write(op: Operation) {
  if (!navigator.onLine)
    throw new Error("Offline: changes are not queued. Retry when connected.");
  const user = auth.currentUser;
  if (!user || (await deadline(user.getIdTokenResult())).claims.admin !== true)
    throw new Error("Administrator sign-in required.");
  return deadline(
    runTransaction(
      db,
      async (tx) => {
        const ref = doc(db, "closures", op.closureId),
          audit = doc(db, "audit", op.id);
        const [a, s] = await Promise.all([tx.get(audit), tx.get(ref)]);
        if (a.exists()) {
          if (
            a.data().closureId !== op.closureId ||
            a.data().actor !== user.uid ||
            a.data().action !== op.action
          )
            throw new Error("Operation ID mismatch");
          return;
        }
        const old = s.data();
        if (
          op.action === "create"
            ? s.exists()
            : !s.exists() || old?.version !== op.version
        )
          throw new Error("Record changed. Reload before making a new change.");
        if (op.input && Object.keys(validate(op.input)).length)
          throw new Error("Correct invalid fields");
        if (old) {
          const error = actionError(
            {
              status: old.status,
              deleted: old.deleted,
              end: old.end.toMillis(),
            },
            op.action,
            op.reason,
            Date.now(),
          );
          if (error) throw new Error(error);
        }
        const input = op.input ? cleanInput(op.input) : undefined;
        const stamp = serverTimestamp();
        let next: Record<string, unknown>;
        if (op.action === "create")
          next = {
            ...input,
            status: "Pending",
            deleted: false,
            creator: user.uid,
            createdAt: stamp,
            reviewer: "",
            reviewReason: "",
            verifiedAt: null,
          };
        else {
          next = { ...old };
          if (op.action === "edit")
            Object.assign(next, input, {
              status: "Pending",
              reviewer: "",
              reviewReason: "",
              verifiedAt: null,
            });
          if (op.action === "approve")
            Object.assign(next, {
              status: "Approved",
              reviewer: user.uid,
              verifiedAt: stamp,
              reviewReason: "",
            });
          if (op.action === "reject")
            Object.assign(next, {
              status: "Rejected",
              reviewer: user.uid,
              verifiedAt: stamp,
              reviewReason: op.reason?.trim(),
            });
          if (op.action === "close") next.status = "Closed";
          if (op.action === "delete") next.deleted = true;
        }
        if (op.input)
          for (const k of ["start", "end"] as const)
            next[k] = Timestamp.fromMillis(op.input[k]);
        for (const k of ["road", "section", "reason", "source"])
          if (typeof next[k] === "string") next[k] = (next[k] as string).trim();
        Object.assign(next, {
          version: op.version + 1,
          modifiedAt: stamp,
          lastOperation: op.id,
          action: op.action,
        });
        tx.set(ref, next);
        tx.set(audit, {
          closureId: op.closureId,
          action: op.action,
          actor: user.uid,
          at: stamp,
          version: op.version + 1,
        });
      },
      { maxAttempts: 1 },
    ),
  );
}
