import Card, { CardBody, CardHeader } from '../../../components/ui/Card';
import { ErrorState } from '../../../components/ui/EmptyState';
import BarChart from '../../../components/charts/BarChart';
import DonutChart from '../../../components/charts/DonutChart';
import ChartCard from '../../../components/charts/ChartCard';
import { CHART_COLORS, DONUT_COLORS } from '../theme';

/**
 * Chart grid. Every chart is driven by a real analytics response; a failed
 * response renders an explicit error card instead of an empty chart.
 */
export default function AnalyticsSection({ charts = [], columns = 2 }) {
  if (!charts.length) return null;

  return (
    <div className={`grid gap-4 ${columns === 1 ? '' : 'lg:grid-cols-2'}`}>
      {charts.map((chart) => {
        const result = chart.result;
        const hasData = Array.isArray(chart.data) && chart.data.length > 0;

        if (result?.error) {
          return (
            <Card key={chart.key}>
              <CardHeader title={chart.title} subtitle={chart.subtitle} />
              <CardBody>
                <ErrorState
                  title="Chart unavailable"
                  message={result.error}
                  onRetry={typeof result.retry === 'function' ? result.retry : undefined}
                />
              </CardBody>
            </Card>
          );
        }

        return (
          <ChartCard
            key={chart.key}
            title={chart.title}
            subtitle={chart.subtitle}
            height={chart.height || 260}
            loading={Boolean(result?.loading)}
            hasData={hasData}
            emptyMessage={chart.emptyMessage || 'No records are available for this chart.'}
          >
            {chart.type === 'donut' ? (
              <DonutChart
                data={chart.data}
                colors={DONUT_COLORS}
                centerLabel={chart.centerLabel}
                height={chart.height || 260}
              />
            ) : (
              <BarChart
                data={chart.data}
                xKey={chart.xKey || 'name'}
                series={[{ key: chart.valueKey || 'value', name: chart.valueLabel || 'Count', color: chart.color || CHART_COLORS.navy }]}
                height={chart.height || 260}
              />
            )}
          </ChartCard>
        );
      })}
    </div>
  );
}
