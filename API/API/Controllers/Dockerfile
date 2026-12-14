FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY API/PhongKham.sln API/
COPY API/API/API.csproj API/API/
COPY API/BLL/BLL.csproj API/BLL/
COPY API/DAL/DAL.csproj API/DAL/
COPY API/Model/Model.csproj API/Model/
RUN dotnet restore API/API/API.csproj
COPY API/ API/
COPY database/ database/
RUN dotnet publish API/API/API.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "PhongKham.API.dll"]
