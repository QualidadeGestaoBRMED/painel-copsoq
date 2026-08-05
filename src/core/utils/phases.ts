// "Demandas Aprovadas (Segurança do Trabalho)" é fase de roteamento interno logo após a triagem:
// o card costuma passar segundos por ela antes de seguir para execução. O nome contém "aprov",
// então qualquer matcher ingênuo a confunde com a aprovação final do cliente.
export function isRoteamentoDemandasAprovadas(normalizedPhaseName: string) {
  return normalizedPhaseName.includes("demandas aprovadas");
}
