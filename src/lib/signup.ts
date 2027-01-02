export const accountHelp = "이미 가입한 이메일이라면 로그인하거나 비밀번호를 재설정해 주세요.";

export function signupMessage(error?: {code?:string; status?:number; name?:string}) {
  const code=error?.code;
  if (!error) return "인증 메일이 도착했다면 인증을 완료해 주세요. "+accountHelp;
  if (error.status===429 || code==="over_email_send_rate_limit" || code==="over_request_rate_limit")
    return "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.";
  if (error.name==="AuthRetryableFetchError" || error.status===0 || (error.status ?? 0)>=500)
    return "인증 서버 연결이 원활하지 않습니다. 잠시 후 다시 시도해 주세요.";
  switch (code) {
    case "email_exists":
    case "user_already_exists": return accountHelp;
    case "email_address_invalid":
    case "invalid_email": return "사용 가능한 이메일 주소인지 확인해 주세요.";
    case "weak_password": return "비밀번호가 보안 조건을 충족하지 않습니다. 8자 이상으로 문자, 숫자와 기호를 조합해 보세요.";
    case "email_not_confirmed": return "이메일 인증을 완료한 후 로그인해 주세요.";
    case "signup_disabled":
    case "email_provider_disabled": return "현재 이메일 가입이 중지되었습니다. 관리자에게 문의해 주세요.";
    default: return "가입 요청을 처리하지 못했습니다. 이메일과 비밀번호를 확인해 주세요. "+accountHelp;
  }
}
