import {
  FieldValue,
  Timestamp,
  type Firestore
} from "firebase-admin/firestore";

// =========================================
// CONFIGURAÇÃO DA CAMPANHA
// =========================================

const TOTAL_NUMEROS = 200;

// =========================================
// LIBERAR RESERVAS EXPIRADAS
// =========================================

export async function liberarReservasExpiradas(
  db: Firestore
) {
  const agora = Timestamp.now();

  // Buscar somente reservas pendentes e vencidas.

  const snapshot = await db
    .collection("reservas")
    .where("status", "==", "pendente")
    .where("expiraEm", "<=", agora)
    .get();

  if (snapshot.empty) {
    return 0;
  }

  let totalLiberado = 0;

  for (const reservaDocumento of snapshot.docs) {
    const quantidade = await db.runTransaction(
      async (transaction) => {
        const reservaRef = reservaDocumento.ref;

        const reservaAtual =
          await transaction.get(reservaRef);

        // Verificar se a reserva ainda existe.

        if (!reservaAtual.exists) {
          return 0;
        }

        const reserva = reservaAtual.data()!;

        // Não alterar reservas já processadas.

        if (reserva.status !== "pendente") {
          return 0;
        }

        // Confirmar novamente se a reserva venceu.

        if (
          !(reserva.expiraEm instanceof Timestamp) ||
          reserva.expiraEm.toMillis() > agora.toMillis()
        ) {
          return 0;
        }

        // =========================================
        // VALIDAR NÚMEROS DA RESERVA
        // =========================================

        const numeros: unknown[] = Array.isArray(
          reserva.numeros
        )
          ? reserva.numeros
          : [];

        const numerosValidos = [
          ...new Set(
            numeros.filter(
              (numero): numero is number =>
                typeof numero === "number" &&
                Number.isInteger(numero) &&
                numero >= 1 &&
                numero <= TOTAL_NUMEROS
            )
          )
        ];

        // =========================================
        // REFERÊNCIAS DOS NÚMEROS
        // =========================================

        const referencias = numerosValidos.map(
          (numero) =>
            db.collection("numeros").doc(
              String(numero).padStart(3, "0")
            )
        );

        // Todas as leituras antes das escritas.

        const documentos = await Promise.all(
          referencias.map((referencia) =>
            transaction.get(referencia)
          )
        );

        let liberados = 0;

        // =========================================
        // LIBERAR NÚMEROS RESERVADOS
        // =========================================

        documentos.forEach((documento, indice) => {
          if (!documento.exists) {
            return;
          }

          const dados = documento.data();

          // Liberar somente números reservados
          // e vinculados à solicitação expirada.

          if (
            dados?.status === "reservado" &&
            dados?.reservaId === reservaDocumento.id
          ) {
            transaction.update(referencias[indice], {
              status: "disponivel",

              reservaId: null,

              participanteId: null,

              atualizadoEm:
                FieldValue.serverTimestamp()
            });

            liberados++;
          }
        });

        // =========================================
        // ATUALIZAR STATUS DA RESERVA
        // =========================================

        transaction.update(reservaRef, {
          status: "expirado",

          expiradoEm:
            FieldValue.serverTimestamp(),

          atualizadoEm:
            FieldValue.serverTimestamp()
        });

        return liberados;
      }
    );

    totalLiberado += quantidade;
  }

  return totalLiberado;
}