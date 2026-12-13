export interface LegalSection {
  heading?: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalPageData {
  slug: string;
  legacyId?: number;
  legacySlug?: string;
  title: string;
  subtitle: string;
  updatedAt?: string;
  sections: LegalSection[];
}

export const STORE_LEGAL_INFO = {
  shopName: "Easy Shop - Tienda Online de Gorras",
  companyName: "Easy Shop",
  ownerName: "Easy Shop",
  nif: "",
  address: "",
  email: "info@example.com",
  schedule: "Lunes a jueves de 8:00 a 14:00 horas",
  domain: "https://example.com",
};

export const LEGAL_PAGES: Record<string, LegalPageData> = {
  envios: {
    slug: "envios",
    legacyId: 1,
    legacySlug: "envios",
    title: "Envíos y Devoluciones",
    subtitle: "Términos de preparación, plazos de entrega internacionales, seguimiento y política de devoluciones",
    sections: [
      {
        heading: "¿Desde dónde enviamos tu pedido?",
        paragraphs: [
          "En Easy Shop trabajamos con envío directo y una red logística internacional para ofrecerte el mayor catálogo al mejor precio. Despachamos nuestros pedidos principalmente desde China (almacén principal), así como desde centros logísticos en Alemania, Francia y siempre desde el almacén más cercano disponible con stock en el momento de tu compra para que la entrega sea lo más rápida posible.",
          "La selección del almacén de salida se realiza de forma automática según la disponibilidad del artículo y tu dirección de entrega, priorizando siempre los almacenes europeos más cercanos (Alemania o Francia) cuando haya stock disponible y realizando el envío directo desde China en el resto de referencias.",
        ],
      },
      {
        heading: "¿Cuándo llegará mi pedido?",
        paragraphs: [
          "Una vez confirmado tu pedido, el periodo de preparación y procesamiento en almacén es de 24 a 72 horas laborables (1 a 4 días hábiles en periodos de alta demanda). Una vez preparado, el producto será enviado y lo recibirás según el almacén de origen y el destino.",
          "En periodos de rebajas, campañas especiales o festivos locales e internacionales, los pedidos pueden demorarse entre 1 y 3 días laborables adicionales.",
          "Los pedidos realizados en fin de semana o días festivos comenzarán a procesarse el siguiente día laborable.",
        ],
      },
      {
        heading: "¿Cuál es el estado de mi pedido y los tiempos medios de entrega?",
        paragraphs: [
          "Al confirmar tu pedido recibirás un correo electrónico de confirmación con tu número de pedido y, en cuanto salga de almacén, tu código de seguimiento para consultar el estado del envío en todo momento.",
          "Los plazos estimados de entrega según el almacén de salida y la localización son los siguientes:",
        ],
        bullets: [
          "Envíos desde almacén europeo más cercano (Alemania / Francia) a España y Europa: 3 - 7 días laborables aprox.",
          "Envíos desde China (almacén principal) a España y Portugal: 7 - 15 días de media.",
          "Reino Unido, Alemania, Países Bajos, Bélgica, Francia, Luxemburgo, Suiza, Austria: 6 - 18 días.",
          "Dinamarca, Suecia, Noruega, Finlandia y resto de Europa: 8 - 22 días.",
          "Estados Unidos y Canadá: 7 - 20 días.",
          "Resto del mundo: 12 - 25 días.",
        ],
      },
      {
        heading: "Seguimiento y envío en paquetes separados",
        paragraphs: [
          "Todos nuestros envíos cuentan con número de seguimiento internacional/nacional que enviaremos a tu correo electrónico en cuanto el transportista recoja el paquete.",
          "Si tu pedido incluye varios productos, es posible que se envíen desde distintos almacenes (por ejemplo, un artículo desde Alemania o Francia y otro desde China) para no retrasar el envío del resto. En ese caso, recibirás los productos en paquetes separados con sus respectivos códigos de seguimiento sin coste adicional para ti.",
          "Los envíos internacionales procedentes de China se gestionan mediante líneas logísticas prioritarias para agilizar el despacho aduanero y la entrega final.",
          "Empresa de mensajería: Ecoscooting, Correos, CTT, GLS, etc., dependiendo del caso, almacén de origen y dirección de entrega.",
        ],
      },
      {
        heading: "¿Qué hago si no llega mi pedido?",
        paragraphs: [
          "Si pasado el plazo de entrega (máximo 50 días en caso de España) no has recibido tu pedido, ponte en contacto con nosotros desde el apartado de consultas de nuestra web o en el email info@example.com. Te atenderemos encantados de lunes a jueves de 8:00 a 14:00 horas.",
          "Si tu artículo está en stock, espera de 1 a 4 días hábiles para procesar tu pedido una vez que se reciba y se liquide el pago. Tenga en cuenta que no hay envío los fines de semana o días festivos.",
        ],
      },
      {
        heading: "¿Cuánto tiempo permanece mi pedido en la oficina de Correos?",
        paragraphs: [
          "En caso de que te encontraras ausente en tu domicilio el día de la entrega, tu pedido permanecerá en las oficinas de Correos por un máximo de 15 días. Por favor, realiza su recogida antes de estos 15 días o tu pedido será retornado de vuelta y tendrás que abonar gastos de envío adicionales, tanto de retorno como de nueva entrega.",
        ],
      },
      {
        heading: "¿Qué hago si recibo un artículo erróneo o defectuoso?",
        paragraphs: [
          "Si recibes un artículo erróneo o roto, nuestra empresa se encargará de resolver el problema sin coste alguno y cambiártelo si se precisa; de lo contrario se procederá a un abono. Para notificar la recepción de un artículo erróneo o defectuoso, ponte en contacto con nosotros en info@example.com.",
        ],
      },
      {
        heading: "1. Condiciones para realizar un cambio o devolución",
        paragraphs: [
          "Para gestionar cualquier cambio o devolución se aplican las siguientes condiciones:",
        ],
        bullets: [
          "No se aceptan reembolsos si el producto es correcto conforme a su descripción, salvo ejercicio del derecho de desistimiento dentro del plazo legal.",
          "Si tu pedido está fuera del plazo de los 14 días naturales para cambios y devoluciones desde la recepción, no será aceptado por Juguetes Max.",
          "Una vez hayamos verificado el producto, el reembolso de tu pedido se realizará en un plazo máximo de 14 días laborables, mediante el mismo método de pago que empleaste al realizar tu pedido.",
          "En periodos especiales los plazos de devolución pueden variar; estas variaciones serán debidamente informadas en tiempo y forma en nuestra página web.",
          "No olvides incluir junto a tu pedido la factura para poder identificar tu pedido.",
          "Si una devolución modifica las condiciones de venta de una promoción (cheques, descuentos, cupones, packs), se deducirá la parte proporcional de la promoción en función de los artículos devueltos en cada caso.",
        ],
      },
      {
        heading: "Garantía de Devolución y Reembolsos",
        paragraphs: [
          "¿No recibiste los productos o llegaron defectuosos? Si no recibiste tus productos dentro del plazo de entrega garantizado (45 - 60 días), recibirás un reembolso completo de nuestra parte.",
          "Sin embargo, no podemos emitir un reembolso completo en las siguientes circunstancias ajenas a nuestro control:",
        ],
        bullets: [
          "Tu pedido de JUGUETESMAX.COM no llegó debido a factores atribuibles al comprador (por ejemplo, habernos proporcionado una dirección de envío incorrecta o incompleta, o no recoger el paquete en Correos en 15 días).",
          "Tu orden no llegó debido a circunstancias de fuerza mayor fuera del control de JUGUETESMAX.COM (por ejemplo: retención aduanera no gestionada por el destinatario o desastres naturales).",
        ],
      },
    ],
  },

  "aviso-legal": {
    slug: "aviso-legal",
    legacyId: 2,
    legacySlug: "legal-notice",
    title: "Aviso Legal",
    subtitle: "Información general LSSI-CE, propiedad intelectual y condiciones de uso de example.com",
    sections: [
      {
        heading: "Resumen de Garantías de Devolución y Envío",
        paragraphs: [
          "En Juguetes Max trabajamos con total transparencia hacia nuestros clientes:",
        ],
        bullets: [
          "Devolución íntegra del dinero si el producto no llega en 60 días.",
          "Reembolso parcial o íntegro si el producto recibido es distinto a la descripción.",
          "Envíos totalmente GRATIS con número de seguimiento incluido (7-15 días de media en España).",
          "Envíos a México y otros países de Latinoamérica incluidos en el precio salvo excepciones indicadas.",
        ],
      },
      {
        heading: "Datos Identificativos y Objeto del Sitio Web",
        paragraphs: [
          "Tiendas MAX informa que este sitio web tiene como objeto facilitar al público en general el conocimiento de nuestras actividades, servicios y, en su caso, la adquisición de nuestros bienes o servicios.",
          "Titular / Responsable: Tiendas MAX.",
          "Correo electrónico de contacto: info@example.com (Horario de atención: lunes a jueves de 8:00 a 14:00 horas).",
        ],
      },
      {
        heading: "Propiedad Intelectual e Industrial",
        paragraphs: [
          "Corresponde a Juguetes Max el ejercicio exclusivo de los derechos de explotación del sitio web https://example.com y de los distintos elementos en él contenidos en cualquier forma y, en especial, los derechos de reproducción, distribución, comunicación pública y transformación. Nada en el presente aviso supone ni será interpretado como licencia, cesión o renuncia de los derechos que le corresponden a Juguetes Max.",
          "Respecto a las citas de productos, marcas y servicios de terceros, Juguetes Max reconoce a favor de sus titulares los correspondientes derechos de propiedad industrial e intelectual, no implicando su sola mención o aparición en la web la existencia de derechos o responsabilidad alguna de Juguetes Max sobre los mismos.",
          "Solo se concede el derecho a la impresión parcial del contenido del sitio web https://example.com siempre que concurran las siguientes condiciones:",
        ],
        bullets: [
          "Que sea compatible con los fines del sitio web https://example.com.",
          "Que se realice con ánimo de obtener la información contenida y no con propósito comercial.",
          "Que ninguno de los documentos o gráficos sea modificado de ninguna manera.",
          "Que sea comunicado previamente a Juguetes Max.",
        ],
      },
      {
        heading: "Responsabilidad y Seguridad Técnica",
        paragraphs: [
          "Tanto el acceso a este sitio web como el uso que pueda hacerse de la información contenida en el mismo es de la exclusiva responsabilidad de quien lo realiza. Juguetes Max no responderá de ninguna consecuencia, daño o perjuicio que pudiera derivarse de dicho acceso o uso de la información.",
          "Juguetes Max puede efectuar, en cualquier momento y sin necesidad de previo aviso, modificaciones y actualizaciones de la información contenida en su web o en la configuración y presentación de esta.",
          "Juguetes Max no asume responsabilidad alguna derivada de la conexión o contenidos de los enlaces de terceros a los que se hace referencia en la web.",
          "Juguetes Max no se hace responsable de los posibles errores de seguridad que se puedan producir ni de los posibles daños que puedan causarse al sistema informático del usuario (hardware y software), los ficheros o documentos almacenados en el mismo, como consecuencia de la presencia de virus en el dispositivo del usuario utilizado para la conexión a los servicios y contenidos de www.example.com, de un mal funcionamiento del navegador o del uso de versiones no actualizadas del mismo.",
        ],
      },
      {
        heading: "Protección de Datos",
        paragraphs: [
          "De conformidad con lo establecido en el Reglamento (UE) 2016/679 (RGPD) y la Ley Orgánica 3/2018 (LOPD-GDD), example.com garantiza la seguridad y confidencialidad de los datos facilitados por sus clientes. Consulta nuestra Política de Privacidad (LOPD y Cookies) para más información.",
        ],
      },
    ],
  },

  tienda: {
    slug: "tienda",
    legacyId: 4,
    legacySlug: "tienda",
    title: "Sobre La Tienda — Easy Shop",
    subtitle: "Tu tienda online especialista en Figuras de Acción, Coleccionismo, Peluches y Regalos",
    sections: [
      {
        heading: "Sobre Juguetes Max",
        paragraphs: [
          "Proyecto Online dedicado a facilitar Figuras de Acción para los internautas. Distintos modelos a elegir especiales para coleccionistas de sagas tan populares como Star Wars, Marvel, Dragon Ball, Naruto, One Piece, Demon Slayer, DC Comics o Videojuegos.",
          "En Juguetes Max tienes acceso a un universo de juguetes de acción, lámparas LED 3D de anime, peluches reversibles y juguetes antiestrés. Recomendamos las figuras de colección expuestas en nuestra tienda online para mayores de 12 años, contando además con secciones específicas de juguetes infantiles y educativos.",
          "Explora diversas categorías de juguetes: los mejores modelos del mercado concentrados en una tienda. Juguetes Trending Topic para coleccionar, regalar, jugar y divertirse sin límites.",
        ],
      },
    ],
  },

  "pago-seguro": {
    slug: "pago-seguro",
    legacyId: 5,
    legacySlug: "pago-seguro",
    title: "Pago Seguro SSL / PayPal y Tarjeta",
    subtitle: "Nuestros pagos son 100% seguros con cifrado SSL y pasarela segura de PayPal",
    sections: [
      {
        heading: "¿Cuál es la forma de pago?",
        paragraphs: [
          "El precio de cada producto será el que se estipule en cada momento en nuestra web. Todos los precios finales mostrados en nuestra tienda online incluyen IVA (21%).",
          "Nuestra tienda incluye el protocolo de seguridad SSL (Secure Socket Layer) para garantizar la satisfacción, confidencialidad y seguridad de las compras de nuestros clientes.",
        ],
      },
      {
        heading: "Métodos de pago disponibles en nuestra tienda online",
        paragraphs: [
          "Ponemos a tu disposición los métodos de pago electrónicos más seguros del mercado:",
        ],
        bullets: [
          "PayPal: Permite pagar directamente con tu cuenta PayPal o tarjeta sin comunicar tus datos financieros en la red. Codifica automáticamente los datos confidenciales con la ayuda de las mejores tecnologías de protección al comprador del mercado.",
          "Tarjeta de crédito o débito (Visa / Mastercard): Pago inmediato asegurado mediante pasarela cifrada con protocolo 3D Secure a través de PayPal.",
        ],
      },
      {
        heading: "¿Tienes dudas durante tu compra?",
        paragraphs: [
          "En el caso de surgir cualquier duda en el proceso de compra, puedes ponerte en contacto con nosotros en el correo electrónico: info@example.com.",
        ],
      },
    ],
  },

  "lopd-y-cookies": {
    slug: "lopd-y-cookies",
    legacyId: 6,
    legacySlug: "lopd-y-cookies",
    title: "Política de Privacidad (LOPD) y Cookies",
    subtitle: "Adaptada al Reglamento (UE) 2016/679 (RGPD), LOPD-GDD 3/2018 y LSSI-CE 34/2002",
    updatedAt: "Actualizada conforme al RGPD (UE) 2016/679 y LOPD-GDD 3/2018",
    sections: [
      {
        heading: "I. POLÍTICA DE PRIVACIDAD Y PROTECCIÓN DE DATOS",
        paragraphs: [
          "Respetando lo establecido en la legislación vigente, Tiendas MAX se compromete a adoptar las medidas técnicas y organizativas necesarias, según el nivel de seguridad adecuado al riesgo de los datos recogidos.",
          "Esta política de privacidad está adaptada a la normativa española y europea vigente en materia de protección de datos personales en internet. En concreto, la misma respeta las siguientes normas:",
        ],
        bullets: [
          "El Reglamento (UE) 2016/679 del Parlamento Europeo y del Consejo, de 27 de abril de 2016, relativo a la protección de las personas físicas en lo que respecta al tratamiento de datos personales y a la libre circulación de estos datos (RGPD).",
          "La Ley Orgánica 3/2018, de 5 de diciembre, de Protección de Datos Personales y garantía de los derechos digitales (LOPD-GDD).",
          "El Real Decreto 1720/2007, de 21 de diciembre (RDLOPD).",
          "La Ley 34/2002, de 11 de julio, de Servicios de la Sociedad de la Información y de Comercio Electrónico (LSSI-CE).",
        ],
      },
      {
        heading: "Identidad del Responsable del Tratamiento",
        paragraphs: [
          "El responsable del tratamiento de los datos personales recogidos en Tiendas MAX es Tiendas MAX (en adelante, Responsable del tratamiento). Sus datos de contacto son los siguientes:",
        ],
        bullets: [
          "Email de contacto: info@example.com",
        ],
      },
      {
        heading: "Registro de Datos de Carácter Personal y Principios Aplicables",
        paragraphs: [
          "En cumplimiento de lo establecido en el RGPD y la LOPD-GDD, le informamos que los datos personales recabados por Easy Shop mediante los formularios extendidos en sus páginas quedarán incorporados y serán tratados en nuestros ficheros con el fin de poder facilitar, agilizar y cumplir los compromisos establecidos entre Easy Shop y el Usuario o el mantenimiento de la relación que se establezca en los formularios que este rellene, o para atender una solicitud, pedido o consulta del mismo.",
          "El tratamiento de los datos personales del Usuario se someterá a los siguientes principios recogidos en el artículo 5 del RGPD:",
        ],
        bullets: [
          "Principio de licitud, lealtad y transparencia: se requerirá en todo momento el consentimiento del Usuario previa información completamente transparente de los fines para los cuales se recogen los datos personales.",
          "Principio de limitación de la finalidad: los datos personales serán recogidos con fines determinados, explícitos y legítimos.",
          "Principio de minimización de datos: los datos personales recogidos serán únicamente los estrictamente necesarios en relación con los fines para los que son tratados.",
          "Principio de exactitud: los datos personales deben ser exactos y estar siempre actualizados.",
          "Principio de limitación del plazo de conservación: los datos personales solo serán mantenidos de forma que se permita la identificación del Usuario durante el tiempo necesario para los fines de su tratamiento.",
          "Principio de integridad y confidencialidad: los datos personales serán tratados de manera que se garantice su seguridad y confidencialidad.",
          "Principio de responsabilidad proactiva: el Responsable del tratamiento será responsable de asegurar que los principios anteriores se cumplen.",
        ],
      },
      {
        heading: "Categorías de Datos, Base Legal y Períodos de Retención",
        paragraphs: [
          "Las categorías de datos que se tratan en Easy Shop son únicamente datos identificativos y de facturación/envío de pedidos. En ningún caso se tratan categorías especiales de datos personales en el sentido del artículo 9 del RGPD.",
          "La base legal para el tratamiento de los datos personales es el consentimiento y la ejecución del contrato de compraventa. El Usuario tendrá derecho a retirar su consentimiento en cualquier momento.",
          "Los datos personales solo serán retenidos durante el tiempo mínimo necesario para los fines de su tratamiento y cumplimiento de obligaciones fiscales/legales, o hasta que el Usuario solicite su supresión o baja.",
          "Los datos personales del Usuario no serán compartidos con terceros con fines comerciales.",
          "Solo los mayores de 14 años podrán otorgar su consentimiento para el tratamiento de sus datos personales de forma lícita por Easy Shop. Si se trata de un menor de 14 años, será necesario el consentimiento de los padres o tutores.",
        ],
      },
      {
        heading: "Derechos Derivados del Tratamiento de los Datos Personales (ARCO / RGPD)",
        paragraphs: [
          "El Usuario podrá ejercer frente al Responsable del tratamiento los siguientes derechos reconocidos en el RGPD y en la Ley Orgánica 3/2018:",
        ],
        bullets: [
          "Derecho de acceso: Obtener confirmación de si Easy Shop está tratando o no sus datos personales y acceder a ellos.",
          "Derecho de rectificación: Solicitar que se modifiquen sus datos personales inexactos o incompletos.",
          "Derecho de supresión ('derecho al olvido'): Obtener la supresión de sus datos personales cuando ya no sean necesarios o retire su consentimiento.",
          "Derecho a la limitación del tratamiento: Solicitar la limitación del tratamiento de sus datos en los supuestos previstos por el RGPD.",
          "Derecho a la portabilidad de los datos: Recibir sus datos personales en un formato estructurado, de uso común y lectura mecánica.",
          "Derecho de oposición: Oponerse a que se lleve a cabo el tratamiento de sus datos de carácter personal.",
          "Derecho a no ser objeto de decisiones individuales automatizadas.",
        ],
      },
      {
        heading: "Cómo Ejercitar tus Derechos y Reclamaciones",
        paragraphs: [
          "El Usuario podrá ejercitar sus derechos mediante comunicación escrita dirigida al Responsable del tratamiento con la referencia 'RGPD-Tiendas MAX', especificando nombre, apellidos, petición concreta y email a efectos de notificaciones, enviándola a:",
          "Correo electrónico: info@example.com.",
          "En caso de que el Usuario considere que existe una infracción de la normativa vigente en la forma en la que se están tratando sus datos personales, tiene derecho a presentar una reclamación ante la Agencia Española de Protección de Datos (https://www.aepd.es).",
        ],
      },
      {
        heading: "II. POLÍTICA DE COOKIES",
        paragraphs: [
          "El acceso a este Sitio Web puede implicar la utilización de cookies. Las cookies son pequeñas cantidades de información que se almacenan en el navegador utilizado por cada Usuario —en los distintos dispositivos que pueda utilizar para navegar— para que el servidor recuerde cierta información que posteriormente y únicamente el servidor que la implementó leerá. Las cookies facilitan la navegación, la hacen más amigable y no dañan el dispositivo de navegación.",
          "Ninguna cookie permite extraer información del disco duro del Usuario o robar información personal. La única manera de que la información privada del Usuario forme parte del archivo Cookie es que el usuario dé personalmente esa información al servidor.",
          "Cookies propias: Son aquellas cookies enviadas al dispositivo del Usuario y gestionadas exclusivamente por Easy Shop para el mejor funcionamiento del Sitio Web (como mantener la cesta de compra, la sesión de cliente o recordar tus preferencias de privacidad).",
          "Cookies de redes sociales y terceros: Easy Shop puede incorporar enlaces o plugins de redes sociales y pasarelas de pago seguras (PayPal). Cada titular dispone de sus propias políticas de cookies (Facebook, Instagram, YouTube, Google, PayPal).",
          "Deshabilitar, rechazar y eliminar cookies: El Usuario puede configurar sus preferencias desde el panel de Cookies de nuestro Sitio Web en cualquier momento, así como deshabilitar o eliminar las cookies instaladas mediante la configuración de su navegador (Chrome, Firefox, Safari, Edge).",
        ],
      },
    ],
  },

  "politica-de-cookies": {
    slug: "politica-de-cookies",
    title: "Política de Cookies",
    subtitle: "Información detallada sobre el uso de cookies técnicas, analíticas y gestión del consentimiento",
    updatedAt: "Cumplimiento LSSI-CE y Guía de Cookies de la AEPD",
    sections: [
      {
        heading: "¿Qué son las cookies y para qué las utilizamos en Tiendas MAX?",
        paragraphs: [
          "Esta tienda utiliza cookies y otras tecnologías para que podamos mejorar tu experiencia en nuestros sitios. Las cookies son pequeños archivos de texto que el navegador almacena en tu dispositivo cuando visitas nuestra tienda online.",
          "Utilizamos cookies propias de carácter técnico para recordar los artículos de tu carrito de compra, proteger los formularios contra ataques CSRF, gestionar la sesión segura y recordar tu elección sobre el banner de cookies.",
        ],
      },
      {
        heading: "Tipos de cookies utilizadas en este Sitio Web",
        paragraphs: [
          "A continuación detallamos las categorías de cookies que empleamos:",
        ],
        bullets: [
          "Cookies Técnicas y Estrictamente Necesarias (Obligatorias): Imprescindibles para el funcionamiento básico de la tienda online (cesta de la compra, token de seguridad CSRF `jm_csrf`, preferencia de consentimiento `juguetesmax_cookie_consent` y pasarela de pago PayPal).",
          "Cookies de Preferencias y Analítica (Opcionales): Nos permiten recordar tus preferencias de visualización y medir de forma agregada y anónima las visitas a las categorías y productos más populares para mejorar nuestro catálogo.",
          "Cookies de Redes Sociales y Marketing (Opcionales): Permiten compartir productos en redes sociales o mostrar promociones relevantes.",
        ],
      },
      {
        heading: "¿Cómo puedes configurar o revocar tu consentimiento?",
        paragraphs: [
          "Puedes aceptar todas las cookies, aceptar únicamente las cookies estrictamente necesarias o personalizar tu elección en cualquier momento haciendo clic en el botón 'Configurar Cookies' situado en el pie de página de la tienda o en el panel inferior de esta misma página.",
          "Adicionalmente, puedes bloquear o eliminar las cookies desde las opciones de privacidad de tu navegador (Google Chrome, Mozilla Firefox, Apple Safari o Microsoft Edge).",
        ],
      },
    ],
  },

  contacto: {
    slug: "contacto",
    title: "Contacto y Preguntas Frecuentes (FAQ)",
    subtitle: "Atención al cliente de Easy Shop y respuestas a las dudas más habituales sobre pedidos y envíos",
    sections: [
      {
        heading: "FAQ — Preguntas Frecuentes de Nuestros Clientes",
        paragraphs: [
          "Antes de escribirnos, revisa las respuestas a las consultas más frecuentes en Easy Shop:",
        ],
        bullets: [
          "He pedido varios juguetes pero solo me ha llegado un modelo: Trabajamos con almacenes en China (principal), Alemania y Francia, enviando siempre desde el almacén más cercano con stock disponible. Si pediste varios artículos, pueden salir de distintos almacenes y llegar en paquetes separados con pocos días de diferencia.",
          "Mi seguimiento no se actualiza: No te preocupes; en algunos tramos internacionales el código de seguimiento tarda unos días en actualizarse hasta que entra en la red local de Correos. En caso de una demora extensa, nosotros nos haremos cargo de enviarte una solución o reembolso.",
          "Mi pedido aún no me ha llegado: Los pedidos a España suelen tardar entre 7 y 15 días de media en llegar (en picos de demanda o campañas especiales pueden demorarse algo más). Todos los envíos cuentan con garantía de entrega.",
        ],
      },
      {
        heading: "Canales de Atención al Cliente",
        paragraphs: [
          "Si tienes cualquier duda sobre un producto, el estado de tu pedido o deseas gestionar una incidencia, escríbenos indicando tu número de pedido o referencia:",
        ],
        bullets: [
          "Correo electrónico: info@example.com",
          "Horario de atención al cliente: Lunes a jueves de 8:00 a 14:00 horas",
        ],
      },
    ],
  },
};

