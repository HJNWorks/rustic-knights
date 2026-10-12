use actix_web::{
    dev::{Service, ServiceRequest, ServiceResponse, Transform, forward_ready},
    http::Method,
    Error, HttpMessage,
};
use crate::models::user::decode_token;
use futures::future::{ready, LocalBoxFuture, Ready};
use std::rc::Rc;

pub struct JwtMiddleware;

impl<S, B> Transform<S, ServiceRequest> for JwtMiddleware
where
    S: Service<ServiceRequest, Response = ServiceResponse<B>, Error = Error> + 'static,
    S::Future: 'static,
    B: 'static,
{
    type Response = ServiceResponse<B>;
    type Error = Error;
    type Transform = JwtMiddlewareService<S>;
    type InitError = ();
    type Future = Ready<Result<Self::Transform, Self::InitError>>;

    fn new_transform(&self, service: S) -> Self::Future {
        ready(Ok(JwtMiddlewareService {
            service: Rc::new(service),
        }))
    }
}

pub struct JwtMiddlewareService<S> {
    service: Rc<S>,
}

fn is_public_path(path: &str) -> bool {
    path == "/health"
        || path == "/auth/login"
        || path == "/auth/register"
        || path == "/auth/guest"
        // Browsers cannot set headers on a WebSocket upgrade; the handler checks `?token=`.
        || path.starts_with("/ws/")
}

impl<S, B> Service<ServiceRequest> for JwtMiddlewareService<S>
where
    S: Service<ServiceRequest, Response = ServiceResponse<B>, Error = Error> + 'static,
    S::Future: 'static,
    B: 'static,
{
    type Response = ServiceResponse<B>;
    type Error = Error;
    type Future = LocalBoxFuture<'static, Result<Self::Response, Self::Error>>;

    forward_ready!(service);

    fn call(&self, req: ServiceRequest) -> Self::Future {
        let service = Rc::clone(&self.service);

        Box::pin(async move {
            if req.method() == Method::OPTIONS || is_public_path(req.path()) {
                return service.call(req).await;
            }

            let auth_header = req
                .headers()
                .get("Authorization")
                .and_then(|header| header.to_str().ok());

            let Some(auth) = auth_header else {
                return Err(actix_web::error::ErrorUnauthorized("Missing authorization"));
            };

            if !auth.starts_with("Bearer ") {
                return Err(actix_web::error::ErrorUnauthorized("Invalid token"));
            }

            match decode_token(&auth[7..]) {
                Some(claims) => {
                    req.extensions_mut().insert(claims);
                    service.call(req).await
                }
                None => Err(actix_web::error::ErrorUnauthorized("Invalid token")),
            }
        })
    }
}
