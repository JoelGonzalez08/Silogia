import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import {
  BookOpenCheck,
  CircleHelp,
  ExternalLink,
  Lightbulb,
  MessageCircleMore,
  Scale,
} from 'lucide-react';

const faqItems = [
  {
    question: '¿Por qué se llama Silogia?',
    answer:
      'El nombre Silogia se inspira en la palabra silogismo, una forma clásica de razonamiento lógico. La plataforma busca ayudarte a estructurar argumentos con mayor claridad, coherencia y solidez.',
  },
  {
    question: '¿Qué hace exactamente la plataforma?',
    answer:
      'Analiza textos argumentativos para identificar premisas, conclusiones y oportunidades de mejora. También te sugiere ajustes para fortalecer la calidad argumentativa de tus escritos.',
  },
  {
    question: '¿Silogia reemplaza el criterio del autor o del docente?',
    answer:
      'No. Silogia funciona como apoyo de análisis. La decisión final sobre contenido, enfoque y validez argumentativa siempre depende del autor y del contexto académico/profesional.',
  },
  {
    question: '¿Para quién está pensada esta herramienta?',
    answer:
      'Para estudiantes, docentes, investigadores, profesionales y cualquier persona que necesite redactar argumentos más claros y mejor fundamentados.',
  },
];

export default function HelpPage() {
  return (
    <div className="flex-1 p-4 md:p-8 bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800">
      <div className="max-w-6xl mx-auto space-y-10">
        <section className="text-center space-y-4">
          <Badge variant="secondary" className="px-3 py-1 text-sm">
            Centro de Ayuda
          </Badge>
          <h1 className="text-4xl md:text-5xl font-bold bg-gradient-to-r from-primary to-blue-600 bg-clip-text text-transparent">
            Preguntas Frecuentes y Conceptos Clave
          </h1>
          <p className="text-lg text-muted-foreground max-w-3xl mx-auto">
            Una guía breve para entender mejor qué es Silogia, cómo interpretar sus resultados y
            por qué estos conceptos son importantes en trabajos argumentativos.
          </p>
        </section>

        <section>
          <Card className="border-2 shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl md:text-2xl">
                <CircleHelp className="h-5 w-5 text-primary" />
                FAQ
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Accordion type="single" collapsible className="w-full">
                {faqItems.map((item) => (
                  <AccordionItem key={item.question} value={item.question}>
                    <AccordionTrigger className="text-left">{item.question}</AccordionTrigger>
                    <AccordionContent className="text-base text-muted-foreground leading-relaxed">
                      {item.answer}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="border-2 border-blue-200 dark:border-blue-900/50 bg-blue-50/60 dark:bg-blue-950/20">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2 text-blue-700 dark:text-blue-300">
                <Scale className="h-5 w-5" />
                Premisa
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Badge className="bg-blue-600 text-white hover:bg-blue-600">Función</Badge>
              <p className="text-sm text-muted-foreground">
                Es la base que aporta razones, evidencia o fundamentos para sostener una idea.
              </p>
            </CardContent>
          </Card>

          <Card className="border-2 border-orange-200 dark:border-orange-900/50 bg-orange-50/60 dark:bg-orange-950/20">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2 text-orange-700 dark:text-orange-300">
                <BookOpenCheck className="h-5 w-5" />
                Conclusión
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Badge className="bg-orange-600 text-white hover:bg-orange-600">Resultado</Badge>
              <p className="text-sm text-muted-foreground">
                Es la afirmación principal a la que llegas después de conectar tus premisas.
              </p>
            </CardContent>
          </Card>

        </section>

        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="border-2 hover:border-primary/40 transition-colors">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <BookOpenCheck className="h-5 w-5 text-primary" />
                ¿Qué es un silogismo?
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-muted-foreground leading-relaxed">
              <p>
                Un silogismo es una estructura de razonamiento deductivo que conecta dos premisas
                con una conclusión lógica.
              </p>
              <p>
                Ejemplo clásico: “Todos los humanos son mortales; Sócrates es humano; por tanto,
                Sócrates es mortal”.
              </p>
              <p>
                En la práctica académica, comprender esta estructura ayuda a detectar si una
                conclusión realmente se desprende de las premisas propuestas.
              </p>
            </CardContent>
          </Card>

          <Card className="border-2 hover:border-primary/40 transition-colors">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <MessageCircleMore className="h-5 w-5 text-primary" />
                ¿Qué son los marcadores discursivos?
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-muted-foreground leading-relaxed">
              <p>
                Son palabras o expresiones que organizan y conectan ideas en un texto, por ejemplo:
                “por lo tanto”, “sin embargo”, “además”, “en cambio”, “en conclusión”.
              </p>
              <p>
                No aportan contenido temático por sí mismos, pero sí guían la relación lógica entre
                enunciados y facilitan la comprensión del argumento.
              </p>
              <p>
                En trabajos argumentativos, su uso adecuado mejora la coherencia, evita saltos
                lógicos y permite que el lector siga con claridad el hilo del razonamiento.
              </p>
            </CardContent>
          </Card>
        </section>

        <section>
          <Card className="border-2 shadow-lg">
            <CardHeader>
              <CardTitle className="text-xl">Errores Comunes en Trabajos Argumentativos</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-lg border p-4 bg-red-50/60 dark:bg-red-950/20 border-red-200 dark:border-red-900/40">
                <p className="font-medium text-sm mb-2">Conclusión sin sustento</p>
                <p className="text-sm text-muted-foreground">
                  Se afirma una idea fuerte sin premisas suficientes o verificables.
                </p>
              </div>
              <div className="rounded-lg border p-4 bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/40">
                <p className="font-medium text-sm mb-2">Saltos lógicos</p>
                <p className="text-sm text-muted-foreground">
                  Faltan conectores y el lector no entiende cómo una idea lleva a la otra.
                </p>
              </div>
              <div className="rounded-lg border p-4 bg-violet-50/60 dark:bg-violet-950/20 border-violet-200 dark:border-violet-900/40">
                <p className="font-medium text-sm mb-2">Generalizaciones</p>
                <p className="text-sm text-muted-foreground">
                  Se extiende una afirmación a todos los casos sin evidencia suficiente.
                </p>
              </div>
            </CardContent>
          </Card>
        </section>

        <section>
          <Card className="border-2 bg-primary/5 border-primary/20">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Lightbulb className="h-5 w-5 text-primary" />
                Importancia de estos conceptos en la plataforma
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-muted-foreground leading-relaxed">
              <p>
                Silogia analiza cómo se conectan tus ideas. Por eso, entender silogismos y
                marcadores discursivos te ayuda a interpretar mejor las sugerencias del sistema.
              </p>
              <p>
                Mientras más clara sea la relación entre premisas y conclusiones, más sólido y
                persuasivo será tu texto.
              </p>
            </CardContent>
          </Card>
        </section>

        <section>
          <Card className="border-2 shadow-lg border-sky-300/80 dark:border-sky-700/60 bg-gradient-to-r from-sky-50 to-indigo-50 dark:from-sky-950/30 dark:to-indigo-950/30">
            <CardHeader>
              <CardTitle className="text-xl">Soporte y Sugerencias</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-muted-foreground leading-relaxed">
              <p className="text-base">
                Si necesitas soporte o deseas compartir comentarios para mejorar el sistema,
                completa el siguiente formulario:
              </p>
              <Button asChild size="lg" className="w-full sm:w-auto gap-2 bg-sky-600 hover:bg-sky-700 text-white">
                <a
                  href="https://forms.gle/M87vRk4MGLhHyxWq5"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Abrir formulario de soporte y mejora en una nueva pestaña"
                >
                  Ir al formulario de soporte
                  <ExternalLink className="h-4 w-4" />
                </a>
              </Button>
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
